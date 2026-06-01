/**
 * socketClient.js - Socket.IO client wrapper
 */

class SocketClient {
  constructor() {
    this.socket = null;
    this.listeners = {};
    this.pendingCallbacks = {};
  }

  connect() {
    this.socket = io();

    // Set up base event listeners
    this.socket.on('connect', () => {
      console.log('Connected to server');
      this.emit('client:connected');
    });

    this.socket.on('disconnect', () => {
      console.log('Disconnected from server');
      this.emit('client:disconnected');
    });

    this.socket.on('error', (error) => {
      console.error('Socket error:', error);
      this.emit('client:error', error);
    });

    return this;
  }

  /**
   * Emit event to server
   */
  emit(event, data) {
    if (this.socket) {
      this.socket.emit(event, data);
    }
  }

  /**
   * Emit event with callback
   */
  emitWithCallback(event, data) {
    return new Promise((resolve, reject) => {
      if (!this.socket) {
        return reject(new Error('Socket not connected'));
      }

      this.socket.emit(event, data, (response) => {
        if (response && response.success === false) {
          reject(new Error(response.error || 'Unknown error'));
        } else {
          resolve(response);
        }
      });
    });
  }

  /**
   * Listen for event
   */
  on(event, callback) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(callback);

    if (this.socket) {
      this.socket.on(event, callback);
    }

    return () => {
      // Unsubscribe function
      this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
      if (this.socket) {
        this.socket.off(event, callback);
      }
    };
  }

  /**
   * Listen for event once
   */
  once(event, callback) {
    if (this.socket) {
      this.socket.once(event, callback);
    }
  }

  /**
   * Disconnect
   */
  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
    }
  }
}

// Create global instance
const socketClient = new SocketClient();
