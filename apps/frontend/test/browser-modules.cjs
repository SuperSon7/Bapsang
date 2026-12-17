const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Load the browser's actual ES module graph, including its root-relative /src imports.
module.exports = function browserModules(globals) {
    const context = vm.createContext(globals);
    const modules = new Map();
    function resolve(specifier, parent) {
        const url = new URL(specifier, parent);
        if (url.origin !== 'https://bapsang.test') throw new Error('Expected a local browser module: ' + url);
        if (!modules.has(url.href)) {
            const filename = path.join(__dirname, '../public', url.pathname);
            const source = readFileSync(filename, 'utf8');
            modules.set(url.href, new vm.SourceTextModule(source, { context, identifier: url.href }));
        }
        return modules.get(url.href);
    }
    return async function load(specifier) {
        const entry = resolve(specifier, 'https://bapsang.test');
        if (entry.status === 'unlinked') {
            await entry.link((child, parent) => resolve(child, parent.identifier));
        }
        if (entry.status === 'linked') await entry.evaluate();
        return entry.namespace;
    };
};
