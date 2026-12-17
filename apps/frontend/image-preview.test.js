const browserModules = require('./test/browser-modules.cjs');

test('discarding a pending preview keeps the restored image when the read finishes', async () => {
    let finishRead;
    class FileReader {
        readAsDataURL() {
            finishRead = () => this.onload({ target: { result: 'data:image/png;base64,old' } });
        }
    }
    const { renderImagePreview } = await browserModules({ FileReader })('/src/shared/utils/fileUtils.js');
    const preview = { closest: () => null };
    renderImagePreview({ name: 'first.png' }, preview, '/saved.png');
    renderImagePreview(null, preview, '/saved.png');
    finishRead();
    expect(preview.src).toBe('/saved.png');
});
