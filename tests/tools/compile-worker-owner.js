'use strict';
// Launch one persistent CompileWorker JVM and emit its client env, then hold the process open until
// stdin EOF so a Python harness can reuse the warm JVM across many pair compiles. The harness reaps us
// (and, transitively, the worker) by closing our stdin. One JVM per reusable unit is the point: the
// 4.13 -> 1.68 s compile drop happens only on the second compile() in the same process.
const cp = require('child_process');
const open = require('./fixtures/compile-worker.js');
const classpath = process.argv[2];
if (!classpath) { console.error('usage: compile-worker-owner.js <classpath>'); process.exit(2); }
(async () => {
    const worker = await open(classpath);
    const env = worker.env();
    console.log('DEAL_TEST_COMPILER_SOCKET=' + env.DEAL_TEST_COMPILER_SOCKET);
    console.log('DEAL_TEST_COMPILER_PID=' + env.DEAL_TEST_COMPILER_PID);
    // Hold the worker: only an owner EOF (harness closes stdin) or signal terminates it.
    process.stdin.resume();
    process.stdin.on('end', async () => { await worker.close(); process.exit(0); });
})().catch((error) => { console.error(error); process.exit(1); });
