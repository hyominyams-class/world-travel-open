import {existsSync} from 'node:fs';

/** Some tests read files that live only on a workstation: retired `public/` candidates that
 * .gitignore keeps out of Git, `assets-src/` originals moved to the Drive archive, and old
 * `output/` evidence. Such a test skips while its file is absent and runs again once the file
 * is restored or remade. */
export const missing=(...paths:string[]):boolean=>paths.some(path=>!existsSync(path));
