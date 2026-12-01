// Shared entry point for the canonical command and its 0.2.0 compatibility alias.
export function runPredictiveGateCli(replay, command) {
  if (process.argv.slice(2).some(arg => arg !== '--draws') || process.argv.length > 3) {
    console.error(`Usage: node ${command} [--draws]`);
    process.exitCode = 1;
  } else {
    const includeDraws = process.argv.includes('--draws');
    console.log(JSON.stringify(replay(), (key, value) => !includeDraws && key === 'chains' ? undefined : value, 2));
  }
}
