// Jest's jsdom environment with the repo's own jsdom version (Sprint 160, ADR-059).
// jest-environment-jsdom 30 pins jsdom ^26, whose parse5 ^7 carries GHSA-wp8c-jm64-5g84 (fixed only
// in parse5 8.1.1). Jest 30 publishes the same environment as @jest/environment-jsdom-abstract, which
// takes the jsdom module as an argument; this is jest-environment-jsdom's own index with jsdom 27.
const JSDOMEnvironment = require('@jest/environment-jsdom-abstract').default
const jsdom = require('jsdom')

class KarmyqJSDOMEnvironment extends JSDOMEnvironment {
  constructor(config, context) {
    super(config, context, jsdom)
  }
}

module.exports = KarmyqJSDOMEnvironment
module.exports.TestEnvironment = KarmyqJSDOMEnvironment
