// lodash debounce needs mocking: https://github.com/facebook/jest/issues/3465#issuecomment-539496798

const debounce = jest.fn((callback, delay) => {
  let timer = null;
  let pendingArgs = null;
  let lastThis = this;

  const cancel = jest.fn(() => {
    if (timer) {
      clearTimeout(timer);
    }
    timer = null;
    pendingArgs = null;
  });

  const flush = jest.fn(() => {
    if (timer) {
      // Clear the timer first, like lodash, so a callback that throws doesn't leave it to fire later
      const args = pendingArgs;
      cancel();
      callback.apply(lastThis, args);
    }
  });

  function wrapped(...args) {
    cancel();

    lastThis = this;
    pendingArgs = args;
    timer = setTimeout(flush, wrapped.delay);
  }

  wrapped.cancel = cancel;
  wrapped.flush = flush;
  wrapped.delay = delay;

  return wrapped;
});

export default debounce;
