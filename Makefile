PYTHON_EXEC:=uv run
TEST_SCOPE=tests/

.PHONY: init develop check lab format build

init: ## Build local development environment
	npm --prefix qslwidgets install
	$(MAKE) build
	uv sync
develop: ## Watch and rebuild the Jupyter widget
	npm run --prefix qslwidgets dev:anywidget
check:  ## Check code for formatting, linting, etc.
	@$(PYTHON_EXEC) pytest -s -v $(TEST_SCOPE)
	@$(PYTHON_EXEC) mypy qsl
	@$(PYTHON_EXEC) pylint qsl
	@$(PYTHON_EXEC) black --diff --check .
lab:  ## Launch a jupyter lab instance 
	ANYWIDGET_HMR=1 $(PYTHON_EXEC) jupyter lab
format:  ## Format all files.
	@$(PYTHON_EXEC) black qsl
build: ## Make a local build of the Python package and wheel
	rm -rf dist qslwidgets/dist
	npm run --prefix qslwidgets build
	uv build
