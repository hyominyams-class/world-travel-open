import {mergeConfig} from 'vite';
import base from './vite.config';
import {perfReports} from './tools/qa/perfReportPlugin';

/** Device frame-log sessions: the shared dev config plus the /__perf-report endpoint.
 * Kept separate so editing it never restarts other running dev servers. */
export default mergeConfig(base,{plugins:[perfReports()]});
