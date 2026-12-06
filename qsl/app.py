from __future__ import annotations

import os
import importlib.resources
import logging
import uuid
from urllib.parse import urlsplit

import bottle
import eel
from gevent import get_hub

from . import common, files

LOGGER = logging.getLogger(__name__)


class MediaLabeler(common.BaseMediaLabeler):
    _tile_sources: dict[str, tuple[str, str, int, int]]
    _tile_namespace: uuid.UUID

    def __init__(
        self,
        items=None,
        jsonpath=None,
        batchSize=None,
        **kwargs,
    ):
        self._tile_sources = {}
        self._tile_namespace = uuid.uuid4()
        super().__init__(
            items=items,
            batchSize=batchSize,
            jsonpath=jsonpath,
            base={
                "url": "http://localhost:8080",
                "serverRoot": os.getcwd(),
            },
            **kwargs,
        )
        self.set_urls_and_type()
        eel.expose(self.init)
        eel.expose(self.sync)

    def resolve_tile_source(self, source):
        files.validate_tile_source(source)
        url = source["url"]
        if not url.startswith("s3://"):
            return source
        parsed = urlsplit(url)
        if (
            any(char in parsed.netloc for char in "{}")
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError("Put S3 tile placeholders in the object key.")
        key = (parsed.netloc, parsed.path[1:], source["minZoom"], source["maxZoom"])
        source_id = uuid.uuid5(self._tile_namespace, repr(key)).hex
        self._tile_sources[source_id] = key
        return {**source, "url": f"/qsl-tiles/{source_id}/{{z}}/{{x}}/{{y}}"}

    def fetch_tile(self, source_id, z, x, y):
        """Serve one tile from a source registered with this labeler."""
        source = self._tile_sources.get(source_id)
        if source is None:
            return bottle.HTTPError(403)
        bucket, key, minimum, maximum = source
        if not minimum <= z <= maximum or not (0 <= x < 2**z and 0 <= y < 2**z):
            return bottle.HTTPError(404)
        return get_hub().threadpool.apply(
            self._read_tile, (bucket, key.format(z=z, x=x, y=y))
        )

    @staticmethod
    def _read_tile(bucket, key):
        try:
            result = files.get_s3().get_object(Bucket=bucket, Key=key)
            with result["Body"] as body:
                data = body.read()
            return bottle.HTTPResponse(
                data,
                headers={
                    "Content-Type": result.get(
                        "ContentType", "application/octet-stream"
                    ),
                    "Cache-Control": "private, max-age=300",
                    "Content-Security-Policy": "sandbox",
                    "X-Content-Type-Options": "nosniff",
                },
            )
        except Exception as error:  # pylint: disable=broad-exception-caught
            if (
                files.botocore is not None
                and isinstance(error, files.botocore.exceptions.ClientError)
                and getattr(error, "response", {}).get("Error", {}).get("Code")
                in ("NoSuchKey", "404")
            ):
                return bottle.HTTPError(404)
            LOGGER.warning("Failed to fetch private S3 tile", exc_info=True)
            return bottle.HTTPError(502, "Unable to fetch private tile.")

    def init(self, key):
        if key in (
            "viewState",
            "urls",
            "type",
            "config",
            "labels",
            "maxCanvasSize",
            "buttons",
            "states",
            "progress",
            "mode",
            "action",
            "idx",
            "indexState",
            "message",
            "maxViewHeight",
            "preload",
        ):
            return getattr(self, key)
        return None

    def sync(self, key, value):
        if key not in (
            "config",
            "labels",
            "states",
            "action",
            "message",
            "indexState",
            "idx",
        ):
            return
        setattr(self, key, value)
        if key == "states":
            self.targets = [
                {**state, "target": target.get("target")}
                for target, state in zip(self.targets, self.states)
            ]
            self.set_buttons()
        if key == "action":
            if not value:
                return
            self.apply_action(value)

    def __setattr__(self, key, value):
        if not key.startswith("_"):
            eel.sync(key, value)  # pylint: disable=no-member
        super().__setattr__(key, value)


# pylint: disable=unused-variable
def start(**kwargs):
    """Start Eel."""
    # A bit of a hack so that `files.build_url` works properly
    eel.BOTTLE_ROUTES = {
        "/files/<path:path>": (
            lambda path: bottle.static_file(path, root=os.getcwd()),
            {},
        ),
        **eel.BOTTLE_ROUTES,
    }
    eel.init(
        os.path.dirname(
            importlib.resources.files("qsl").joinpath(
                "../qslwidgets/dist/eel/index.html"
            )
        ),
        [".js", ".html"],
    )
    labeler = MediaLabeler(**kwargs)
    app = bottle.Bottle()
    app.get(
        "/qsl-tiles/<source_id>/<z:int>/<x:int>/<y:int>", callback=labeler.fetch_tile
    )
    eel.start(
        "index.html",
        mode="chrome-app",
        app=app,
        host="localhost",
        port=8080,
        size=(1280, 800),
    )
