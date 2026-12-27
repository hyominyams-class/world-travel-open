import {createServer} from 'vite';
// Keep an ongoing 20-minute measurement from restarting on unrelated HMR edits.
const server=await createServer({server:{host:'127.0.0.1',port:5176,strictPort:true,hmr:false}});
await server.listen();server.printUrls();
