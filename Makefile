.PHONY: check-node-version check-npm-version check-installation install build typecheck unit-tests run

check-node-version:
	@node -v | grep -q 'v22' || (echo "Node.js LTS version is required." && exit 1)

check-npm-version: check-node-version
	@npm -v | grep -q '^10\.' || (echo "npm version 10.x is required." && exit 1)

check-installation: check-node-version check-npm-version
	@if [ ! -d "node_modules" ]; then echo "Dependencies are not installed. Run make install." && exit 1; fi

install: check-node-version check-npm-version
	@npm install;

build: check-node-version check-npm-version check-installation
	@npm run build;

typecheck: check-node-version check-npm-version check-installation
	@npm run typecheck;

unit-tests: check-node-version check-npm-version check-installation
	@npm test;

run: check-node-version check-npm-version check-installation
	@npm run --silent build > /dev/null;
	@node dist/server/cli.js;
