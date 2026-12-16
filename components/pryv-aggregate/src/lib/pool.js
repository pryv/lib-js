/**
 * @license
 * [BSD-3-Clause](https://github.com/pryv/lib-js/blob/master/LICENSE)
 */

/**
 * A promise pool: `run(fn)` starts `fn()` when fewer than `concurrency` runs
 * are in flight, else queues it. Returns `fn()`'s promise.
 * @param {number} concurrency - positive integer
 * @returns {<T>(fn: () => Promise<T>) => Promise<T>}
 */
function createPool (concurrency) {
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new TypeError('concurrency must be a positive integer, got: ' + concurrency);
  }
  let active = 0;
  const queue = [];

  function pump () {
    while (active < concurrency && queue.length > 0) {
      const { fn, resolve, reject } = queue.shift();
      active++;
      Promise.resolve()
        .then(fn)
        .then(resolve, reject)
        .finally(() => {
          active--;
          pump();
        });
    }
  }

  return function run (fn) {
    return new Promise((resolve, reject) => {
      queue.push({ fn, resolve, reject });
      pump();
    });
  };
}

module.exports = { createPool };
