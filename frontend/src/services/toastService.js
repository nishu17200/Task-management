// Toast notification service - using event-based system
// No external dependencies, uses Framer Motion + CSS

const toastListeners = [];

const toastService = {
  subscribe(listener) {
    toastListeners.push(listener);
    return () => {
      const index = toastListeners.indexOf(listener);
      if (index > -1) {
        toastListeners.splice(index, 1);
      }
    };
  },

  notify(toast) {
    const id = Date.now();
    const toastWithId = { ...toast, id };

    toastListeners.forEach(listener => listener(toastWithId));

    // Auto-remove after duration
    const duration = toast.duration || 5000;
    setTimeout(() => {
      this.remove(id);
    }, duration);

    return id;
  },

  remove(id) {
    toastListeners.forEach(listener => listener({ id, remove: true }));
  },

  success(message, title = 'Success') {
    return this.notify({
      type: 'success',
      title,
      message,
    });
  },

  error(message, title = 'Error') {
    return this.notify({
      type: 'error',
      title,
      message,
    });
  },

  warning(message, title = 'Warning') {
    return this.notify({
      type: 'warning',
      title,
      message,
    });
  },

  info(message, title = 'Info') {
    return this.notify({
      type: 'info',
      title,
      message,
    });
  },

  permission(message) {
    return this.error(message, 'Access Denied');
  },
};

export default toastService;
