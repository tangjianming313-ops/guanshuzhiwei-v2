importScripts('./v3-engine.js?v=5');
'use strict';
self.onmessage = function(event) {
  const payload = event.data || {};
  try {
    const options = Object.assign({}, payload.options || {}, {
      onProgress: function(completed, total) {
        self.postMessage({ type:'progress', completed, total });
      }
    });
    const result = self.GSZWV3Engine.backtest(
      payload.history || [], payload.config || {}, payload.sets || [], options
    );
    self.postMessage({ type:'done', result });
  } catch (error) {
    self.postMessage({ type:'error', message: error && error.message ? error.message : String(error) });
  }
};
