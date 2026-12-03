// Serialize catalog writes and media deletions within this local server process.
// Deploy a single API instance; multi-instance use requires MongoDB transactions/locking.
let pending = Promise.resolve();
export function catalogWrite(action) {
  const result = pending.then(action);
  pending = result.catch(() => {});
  return result;
}
