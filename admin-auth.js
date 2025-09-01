/**
 * Admin Authentication and Authorization
 * 
 * This module handles admin authentication and secure access to administrative features.
 * It implements password-based protection for admin-only sections and operations.
 */

// State management for admin authentication
const AUTH = {
  // Whether the user is authenticated as an admin
  isAuthenticated: false,
  
  // The expected password for admin authentication
  PASSWORD: 'web warrior',
  
  // Session timeout in milliseconds (2 hours)
  SESSION_TIMEOUT: 2 * 60 * 60 * 1000,
  
  // When the current session will expire
  sessionExpiry: null,

  // Elements that should only be visible to admins
  adminElements: [],

  // Elements that should be hidden from non-admins
  nonAdminElements: []
};

/**
 * Initialize admin authentication on page load
 */
function initAdminAuth() {
  // Get admin button and password modal
  const adminBtn = document.getElementById('adminBtn');
  const passwordModal = document.getElementById('passwordModal');
  const passwordForm = document.getElementById('passwordForm');
  const passwordStatus = document.getElementById('passwordStatus');

  if (!adminBtn || !passwordModal || !passwordForm) return;

  // Collect all admin-only elements
  collectAdminElements();
  
  // Check for existing valid session
  checkExistingSession();
  
  // Update UI based on authentication state
  updateAdminUI();

  // Admin button click handler
  adminBtn.addEventListener('click', () => {
    if (AUTH.isAuthenticated) {
      // If already authenticated, ask if they want to log out
      if (confirm('Do you want to log out of admin mode?')) {
        logoutAdmin();
      }
    } else {
      // Show password modal
      passwordModal.showModal();
    }
  });

  // Password form submission
  passwordForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const password = document.getElementById('adminPassword').value;
    
    if (password === AUTH.PASSWORD) {
      // Password is correct
      loginAdmin();
      passwordModal.close();
      passwordForm.reset();
      passwordStatus.textContent = '';
    } else {
      // Password is incorrect
      passwordStatus.textContent = 'Incorrect password. Please try again.';
      passwordStatus.style.color = 'var(--c-danger)';
    }
  });

  // Apply protection to admin forms
  protectAdminForms();
}

/**
 * Check for an existing valid admin session
 */
function checkExistingSession() {
  try {
    const sessionData = JSON.parse(localStorage.getItem('rc-admin-session'));
    if (sessionData && sessionData.expiry && new Date(sessionData.expiry) > new Date()) {
      // Valid session found
      AUTH.isAuthenticated = true;
      AUTH.sessionExpiry = new Date(sessionData.expiry);
      
      // Set up expiry timeout
      const timeRemaining = new Date(sessionData.expiry) - new Date();
      setTimeout(() => {
        logoutAdmin();
      }, timeRemaining);
      
      console.log('Admin session restored. Expires in', Math.round(timeRemaining / 60000), 'minutes');
    } else {
      // No valid session
      localStorage.removeItem('rc-admin-session');
      AUTH.isAuthenticated = false;
      AUTH.sessionExpiry = null;
    }
  } catch (e) {
    // Error parsing session data
    localStorage.removeItem('rc-admin-session');
    AUTH.isAuthenticated = false;
    AUTH.sessionExpiry = null;
  }
}

/**
 * Collect all admin-only elements in the page
 */
function collectAdminElements() {
  // Elements to show only to admins
  AUTH.adminElements = [
    document.getElementById('openMemberForm'),
    document.getElementById('openEventForm'),
    document.getElementById('refreshMembers'),
    document.getElementById('refreshEvents')
  ].filter(Boolean);

  // Additional elements that will be set to non-admin-only
  // (These will be shown to everyone but with different behavior)
  AUTH.nonAdminElements = [
    // Any elements that should be visible but behave differently for non-admins
  ].filter(Boolean);
}

/**
 * Log in as admin
 */
function loginAdmin() {
  AUTH.isAuthenticated = true;
  const expiry = new Date(Date.now() + AUTH.SESSION_TIMEOUT);
  AUTH.sessionExpiry = expiry;
  
  // Save session in localStorage
  localStorage.setItem('rc-admin-session', JSON.stringify({
    expiry: expiry.toISOString()
  }));
  
  // Set timeout to automatically log out
  setTimeout(() => {
    logoutAdmin();
  }, AUTH.SESSION_TIMEOUT);
  
  // Update UI
  updateAdminUI();
  
  // Notify user
  alert('Admin access granted. You can now add, edit, and delete content.');
}

/**
 * Log out from admin
 */
function logoutAdmin() {
  AUTH.isAuthenticated = false;
  AUTH.sessionExpiry = null;
  
  // Remove session from localStorage
  localStorage.removeItem('rc-admin-session');
  
  // Update UI
  updateAdminUI();
  
  // Notify user
  alert('You have been logged out of admin mode.');
}

/**
 * Update UI based on authentication state
 */
function updateAdminUI() {
  // Show/hide admin-only elements
  AUTH.adminElements.forEach(el => {
    if (el) {
      if (AUTH.isAuthenticated) {
        el.style.display = '';
      } else {
        el.style.display = 'none';
      }
    }
  });
  
  // Update admin button appearance
  const adminBtn = document.getElementById('adminBtn');
  if (adminBtn) {
    if (AUTH.isAuthenticated) {
      adminBtn.classList.add('admin-active');
      adminBtn.setAttribute('aria-label', 'Admin Mode Active (Click to Logout)');
      adminBtn.textContent = '👑';
    } else {
      adminBtn.classList.remove('admin-active');
      adminBtn.setAttribute('aria-label', 'Admin Login');
      adminBtn.textContent = '👤';
    }
  }

  // Find specific sections that need to be admin-protected
  const memberActions = document.querySelector('#members .section-actions');
  const eventActions = document.querySelector('#events .section-actions');

  // Apply admin-only styles to sections
  [memberActions, eventActions].forEach(section => {
    if (section) {
      if (AUTH.isAuthenticated) {
        section.classList.remove('admin-only');
      } else {
        section.classList.add('admin-only');
      }
    }
  });
}

/**
 * Protect admin forms from unauthorized submissions
 */
function protectAdminForms() {
  // Member form protection
  const memberForm = document.getElementById('memberForm');
  if (memberForm) {
    const originalSubmit = memberForm.onsubmit;
    memberForm.onsubmit = function(e) {
      if (!AUTH.isAuthenticated) {
        e.preventDefault();
        e.stopPropagation();
        alert('Authentication required. Please log in as admin to perform this action.');
        document.getElementById('memberDialog').close();
        return false;
      }
      // Continue with original handler if authenticated
      return originalSubmit ? originalSubmit.call(this, e) : true;
    };
  }

  // Event form protection
  const eventForm = document.getElementById('eventForm');
  if (eventForm) {
    const originalSubmit = eventForm.onsubmit;
    eventForm.onsubmit = function(e) {
      if (!AUTH.isAuthenticated) {
        e.preventDefault();
        e.stopPropagation();
        alert('Authentication required. Please log in as admin to perform this action.');
        document.getElementById('eventDialog').close();
        return false;
      }
      // Continue with original handler if authenticated
      return originalSubmit ? originalSubmit.call(this, e) : true;
    };
  }

  // Protect buttons that open admin forms
  const openMemberForm = document.getElementById('openMemberForm');
  if (openMemberForm) {
    const originalClick = openMemberForm.onclick;
    openMemberForm.onclick = function(e) {
      if (!AUTH.isAuthenticated) {
        e.preventDefault();
        e.stopPropagation();
        alert('Authentication required. Please log in as admin to add members.');
        return false;
      }
      // Continue with original handler if authenticated
      return originalClick ? originalClick.call(this, e) : true;
    };
  }

  const openEventForm = document.getElementById('openEventForm');
  if (openEventForm) {
    const originalClick = openEventForm.onclick;
    openEventForm.onclick = function(e) {
      if (!AUTH.isAuthenticated) {
        e.preventDefault();
        e.stopPropagation();
        alert('Authentication required. Please log in as admin to add events.');
        return false;
      }
      // Continue with original handler if authenticated
      return originalClick ? originalClick.call(this, e) : true;
    };
  }

  // Protect refresh buttons
  const refreshMembers = document.getElementById('refreshMembers');
  if (refreshMembers) {
    const originalClick = refreshMembers.onclick;
    refreshMembers.onclick = function(e) {
      if (!AUTH.isAuthenticated) {
        e.preventDefault();
        e.stopPropagation();
        alert('Authentication required. Please log in as admin to refresh member data.');
        return false;
      }
      // Continue with original handler if authenticated
      return originalClick ? originalClick.call(this, e) : true;
    };
  }

  const refreshEvents = document.getElementById('refreshEvents');
  if (refreshEvents) {
    const originalClick = refreshEvents.onclick;
    refreshEvents.onclick = function(e) {
      if (!AUTH.isAuthenticated) {
        e.preventDefault();
        e.stopPropagation();
        alert('Authentication required. Please log in as admin to refresh event data.');
        return false;
      }
      // Continue with original handler if authenticated
      return originalClick ? originalClick.call(this, e) : true;
    };
  }
}

/**
 * Check if current user is authenticated as admin
 * Use this function before performing any admin actions
 * @returns {boolean} True if authenticated as admin
 */
function isAdminAuthenticated() {
  return AUTH.isAuthenticated;
}

// Initialize admin authentication when document is ready
document.addEventListener('DOMContentLoaded', initAdminAuth);