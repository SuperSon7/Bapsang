const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Load the browser's actual ES module graph, including its root-relative /src imports.
module.exports = function browserModules(globals, overrides = {}) {
    const context = vm.createContext(globals);
    const modules = new Map();
    function resolve(specifier, parent) {
        const url = new URL(specifier, parent);
        if (url.origin !== 'https://bapsang.test') throw new Error('Expected a local browser module: ' + url);
        if (!modules.has(url.href)) {
            if (Object.hasOwn(overrides, url.pathname)) {
                const exports = overrides[url.pathname];
                const mock = new vm.SyntheticModule(Object.keys(exports), function () {
                    for (const [name, value] of Object.entries(exports)) this.setExport(name, value);
                }, { context, identifier: url.href });
                modules.set(url.href, mock);
                return mock;
            }
            const filename = path.join(__dirname, '../public', url.pathname);
            const source = readFileSync(filename, 'utf8');
            modules.set(url.href, new vm.SourceTextModule(source, {
                context, identifier: url.href,
                importModuleDynamically: (child, parent) => load(child, parent.identifier),
            }));
        }
        return modules.get(url.href);
    }
    async function load(specifier, parent = 'https://bapsang.test') {
        const entry = resolve(specifier, parent);
        if (entry.status === 'unlinked') {
            await entry.link((child, parent) => resolve(child, parent.identifier));
        }
        if (entry.status === 'linked') await entry.evaluate();
        return entry.namespace;
    }
    return load;
};
