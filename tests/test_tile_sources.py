from io import BytesIO

import pytest

from qsl import common, files


GRID = {
    "bounds": [-1000, -1000, 1000, 1000],
    "width": 1024,
    "height": 1024,
}
PUBLIC_TILES = {
    "type": "web-mercator",
    "url": "https://example.test/{z}/{x}/{y}.png",
    "minZoom": 0,
    "maxZoom": 16,
    "tileSize": 256,
}


def test_tiled_items_boundary_and_stack_source_resolution():
    photo = "https://example.test/photo.png"
    tiled_image = {**PUBLIC_TILES, "referenceGrid": GRID}
    stack = {
        "referenceGrid": GRID,
        "images": [
            {"target": PUBLIC_TILES, "name": "Map"},
            {"target": photo, "name": "Photo", "transform": [[1, 0, 8], [0, 1, -3]]},
        ],
    }
    labeler = common.BaseMediaLabeler(
        items=[
            {"target": photo},
            {"target": tiled_image},
            {"type": "image-stack", "target": stack},
            {"target": photo},
        ],
        base={"url": "http://localhost", "serverRoot": "/"},
        batchSize=3,
        advanceOnSave=False,
    )
    assert labeler.urls == [photo]
    assert labeler.preload == [photo]
    labeler.next()
    assert labeler.urls == [tiled_image]
    labeler.next()
    assert labeler.urls == [stack]
    labeler.labels = {"dimensions": {"width": GRID["width"], "height": GRID["height"]}}
    labeler.save()
    assert labeler.items[2]["labels"] == labeler.labels
    assert labeler.targets[0]["visible"]
    labeler.next()
    assert labeler.urls == [photo]
    labeler.prev()
    assert labeler.urls == [stack]
    labeler.prev()
    assert labeler.urls == [tiled_image]


def test_tile_reference_grid_and_source_validation():
    labeler = object.__new__(common.BaseMediaLabeler)
    with pytest.raises(ValueError, match="referenceGrid"):
        labeler.resolve_image_source(PUBLIC_TILES)
    with pytest.raises(ValueError, match="referenceGrid"):
        labeler.resolve_image_source(PUBLIC_TILES, {**GRID, "width": 0})
    with pytest.raises(ValueError, match="URL must contain"):
        labeler.resolve_image_source(
            {**PUBLIC_TILES, "url": "https://example.test/{z}/{x}"}, GRID
        )


def test_private_tile_proxy_uses_registered_case_sensitive_keys(monkeypatch):
    pytest.importorskip("eel")
    from qsl import app

    s3 = pytest.importorskip("botocore.exceptions")
    calls = []

    class MockS3:
        def get_object(self, *, Bucket, Key):
            calls.append((Bucket, Key))
            if Key.endswith("/1.png"):
                raise s3.ClientError({"Error": {"Code": "NoSuchKey"}}, "GetObject")
            if Key.endswith("/2.png"):
                raise s3.ClientError({"Error": {"Code": "AccessDenied"}}, "GetObject")
            return {"Body": BytesIO(b"tile"), "ContentType": "image/png"}

    monkeypatch.setattr(app.eel, "sync", lambda *args: None, raising=False)
    monkeypatch.setattr(app.eel, "expose", lambda *args: None)
    monkeypatch.setattr(files, "get_s3", MockS3)
    private = {
        **PUBLIC_TILES,
        "url": "s3://imagery/Survey/{z}/{x}/{y}.png",
        "referenceGrid": GRID,
    }
    labeler = app.MediaLabeler(items=[{"target": private}])
    source_id = labeler.urls[0]["url"].split("/")[2]

    assert labeler.resolve_tile_source(private) == labeler.urls[0]
    assert labeler.init("_tile_sources") is None
    labeler.sync("_tile_sources", {})
    assert labeler.fetch_tile("unknown", 2, 1, 0).status_code == 403
    assert labeler.fetch_tile(source_id, 2, 4, 0).status_code == 404
    tile = labeler.fetch_tile(source_id, 2, 1, 0)
    assert tile.status_code == 200
    assert tile.body == b"tile"
    assert tile.content_type == "image/png"
    assert labeler.fetch_tile(source_id, 2, 1, 1).status_code == 404
    assert labeler.fetch_tile(source_id, 2, 1, 2).status_code == 502
    assert calls == [
        ("imagery", "Survey/2/1/0.png"),
        ("imagery", "Survey/2/1/1.png"),
        ("imagery", "Survey/2/1/2.png"),
    ]


@pytest.mark.parametrize("scheme", ["XYZ", "wms", "", None, 1, []])
def test_tile_source_rejects_unsupported_schemes(scheme):
    with pytest.raises(ValueError, match="scheme"):
        files.validate_tile_source({**PUBLIC_TILES, "scheme": scheme})


def test_cli_reopens_mixed_scheme_stack_and_proxies_tms_row(monkeypatch, tmp_path):
    import json

    pytest.importorskip("eel")
    from click.testing import CliRunner

    from qsl import app, cli

    project = tmp_path / "review.json"
    private = {
        **PUBLIC_TILES,
        "url": "s3://imagery/Survey/{z}/{x}/{y}.png",
        "scheme": "tms",
    }
    stack = {
        "referenceGrid": GRID,
        "images": [
            {"name": "XYZ", "target": PUBLIC_TILES},
            {"name": "TMS", "target": private, "transform": [[1, 0, 8], [0, 1, -3]]},
        ],
    }
    project.write_text(
        json.dumps(
            {
                "items": [{"type": "image-stack", "target": stack}],
                "config": {"image": [], "regions": []},
                "advanceOnSave": False,
            }
        ),
        encoding="utf-8",
    )
    exposed = {}
    calls = []

    class MockS3:
        def get_object(self, *, Bucket, Key):
            calls.append((Bucket, Key))
            return {"Body": BytesIO(b"tile")}

    def start_eel(*args, **kwargs):
        route = next(
            route
            for route in kwargs["app"].routes
            if route.rule.startswith("/qsl-tiles/")
        )
        xyz, tms = exposed["init"]("urls")[0]["images"]
        assert xyz["target"] == PUBLIC_TILES
        assert tms["target"]["scheme"] == "tms"
        source_id = tms["target"]["url"].split("/")[2]
        # The browser has already converted XYZ row 2 to requested TMS row 5.
        response = route.callback(source_id, 3, 1, 5)
        assert response.status_code == 200
        assert response.body == b"tile"
        exposed["sync"]("labels", {"image": {"review": ["done"]}})
        exposed["sync"]("action", "save")

    monkeypatch.setattr(app.eel, "sync", lambda *args: None, raising=False)
    monkeypatch.setattr(app.eel, "expose", lambda fn: exposed.update({fn.__name__: fn}))
    monkeypatch.setattr(app.eel, "init", lambda *args: None)
    monkeypatch.setattr(app.eel, "start", start_eel)
    monkeypatch.setattr(files, "get_s3", MockS3)

    for _ in range(2):
        result = CliRunner().invoke(
            cli.cli, ["label", str(project)], catch_exceptions=False
        )
        assert result.exit_code == 0, result.output
        saved = json.loads(project.read_text(encoding="utf-8"))
        assert saved["items"][0]["target"] == stack
        assert saved["items"][0]["labels"] == {"image": {"review": ["done"]}}

    assert calls == [("imagery", "Survey/3/1/5.png")] * 2
