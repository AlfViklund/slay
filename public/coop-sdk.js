(function (global) {
  class CoopSDK {
    constructor() {
      this.listeners = {
        INIT_SESSION: [],
        NETWORK_STATE: [],
        PEER_ACTION: []
      };

      this._messageListener = (event) => {
        const msg = event.data;
        if (!msg) return;

        let actionType = null;
        let payload = null;

        if (msg.type === 'platform_event') {
          actionType = msg.action;
          payload = msg.payload;
        } else if (msg.type === 'INIT_SESSION' || msg.type === 'NETWORK_STATE' || msg.type === 'PEER_ACTION') {
          actionType = msg.type;
          payload = msg.payload !== undefined ? msg.payload : msg;
        }

        if (actionType && this.listeners[actionType]) {
          this.listeners[actionType].forEach(callback => {
            try {
              callback(payload);
            } catch (e) {
              console.error('Error in CoopSDK callback for event ' + actionType, e);
            }
          });
        }
      };

      window.addEventListener('message', this._messageListener);
    }

    init(onInitCallback) {
      if (typeof onInitCallback === 'function') {
        this.on('INIT_SESSION', onInitCallback);
      }
      this.sendReady();
    }

    sendReady() {
      window.parent.postMessage({
        type: 'game_event',
        action: 'READY_TO_PLAY',
        payload: null
      }, '*');
    }

    broadcast(actionType, data) {
      window.parent.postMessage({
        type: 'game_event',
        action: 'BROADCAST_REQ',
        payload: {
          action_type: actionType,
          data: data
        }
      }, '*');
    }

    commitState(state) {
      window.parent.postMessage({
        type: 'game_event',
        action: 'COMMIT_STATE',
        payload: {
          state: state
        }
      }, '*');
    }

    endSession(result) {
      let payload = result;
      if (!result || typeof result !== 'object') {
        payload = { result: { status: result }, score: 0 };
      } else if (result.result === undefined && result.score === undefined) {
        payload = { result: result, score: 0 };
      }
      window.parent.postMessage({
        type: 'game_event',
        action: 'SESSION_END',
        payload: payload
      }, '*');
    }

    on(eventType, callback) {
      if (this.listeners[eventType] && typeof callback === 'function') {
        this.listeners[eventType].push(callback);
      }
    }

    destroy() {
      window.removeEventListener('message', this._messageListener);
    }
  }

  // Attach to global window object
  global.CoopSDK = CoopSDK;

  // Also support CommonJS / ES modules export if loader is present
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CoopSDK;
  }
})(typeof window !== 'undefined' ? window : this);
