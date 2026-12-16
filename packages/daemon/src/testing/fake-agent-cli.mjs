#!/usr/bin/env node
// 테스트 전용 가짜 에이전트 CLI: stdin 을 읽어 stdout 에 echo 하고 플래그대로 종료한다.
// --version · --exit=<code> · --sleep=<ms> · --stderr=<text> · --print-env=<NAME>
const args = process.argv.slice(2);
const flag = (name) => {
  const hit = args.find((arg) => arg.startsWith(`--${name}=`));
  return hit === undefined ? undefined : hit.slice(name.length + 3);
};
if (args.includes('--version')) {
  process.stdout.write('fake-agent 1.2.3\n');
  process.exit(0);
}
const exitCode = Number(flag('exit') ?? '0');
const sleepMs = Number(flag('sleep') ?? '0');
const stderrText = flag('stderr');
const envName = flag('print-env');
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  input += chunk;
});
process.stdin.on('end', () => {
  process.stdout.write(`received ${input.length} chars\n`);
  if (stderrText !== undefined) {
    process.stderr.write(`${stderrText}\n`);
  }
  if (envName !== undefined) {
    process.stdout.write(`env:${envName}=${process.env[envName] ?? '<unset>'}\n`);
  }
  setTimeout(() => process.exit(exitCode), sleepMs);
});
