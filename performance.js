/**
 * Performance optimizations for faster loading
 * 
 * This file contains performance enhancement utilities to improve page load times,
 * reduce perceived latency, and handle Google Sheet connection issues gracefully.
 */

// Performance tracking
const PERFORMANCE = {
  startTime: Date.now(),
  loadEvents: [],
  track: function(event) {
    this.loadEvents.push({
      event: event,
      time: Date.now() - this.startTime
    });
    
    console.log(`[PERF] ${event}: ${Date.now() - this.startTime}ms`);
  },
  getReport: function() {
    return this.loadEvents;
  }
};

// Track initial load time
PERFORMANCE.track('Performance.js loaded');

// Force use sample data instead of Google Sheets API
function useLocalDataOnly() {
  CONFIG.USE_SAMPLE_DATA = true;
  localStorage.setItem('rc-use-sample-data', 'true');
  displayConnectionStatus('Using local data only', 'success');
  
  // Reload the page
  setTimeout(() => location.reload(), 1000);
}

// Load data with progressive enhancement
function loadWithPriorityContent() {
  CONFIG.PRIORITY_CONTENT = true;
  localStorage.setItem('rc-priority-content', 'true');
  displayConnectionStatus('Priority content loading enabled', 'success');
  
  // Reload the page
  setTimeout(() => location.reload(), 1000);
}

/**
 * Optimized data loading with prioritized UI rendering
 * Shows UI immediately and loads data in the background
 */
function initPriorityLoading() {
  PERFORMANCE.track('Priority loading initialized');
  
  // Track when elements become visible
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const id = entry.target.id;
        PERFORMANCE.track(`Section visible: ${id}`);
        observer.unobserve(entry.target);
      }
    });
  });
  
  // Observe all main sections
  ['hero', 'about', 'members', 'events', 'programming', 'faq', 'contact'].forEach(id => {
    const section = document.getElementById(id);
    if (section) observer.observe(section);
  });
  
  // Setup priority-based UI initialization
  document.addEventListener('DOMContentLoaded', () => {
    PERFORMANCE.track('DOMContentLoaded');
    
    // First priority: Core UI components (immediate)
    initTheme();
    initNav();
    initFAQ();
    initBackTop();
    PERFORMANCE.track('Core UI initialized');
    
    // Second priority: Canvas and animations (slight delay)
    setTimeout(() => {
      if (document.getElementById('fx-canvas')) {
        initCanvas();
        PERFORMANCE.track('Canvas initialized');
      }
    }, 200);
    
    // Third priority: Forms and interactive elements
    setTimeout(() => {
      initContactForm();
      initMemberForm();
      initEventForm();
      initFilters();
      initResourceButtons();
      initResourceSearch();
      initLanguageResources();
      initDebugTools();
      PERFORMANCE.track('Interactive elements initialized');
      
      // Hide loading at this point - UI is ready
      showLoading(false);
    }, 300);
    
    // Final priority: Load data
    setTimeout(() => {
      if (CONFIG.USE_SAMPLE_DATA) {
        const sampleData = initSampleData();
        members = sampleData.members;
        events = sampleData.events;
        hydrateDerived();
        renderAll();
        PERFORMANCE.track('Sample data loaded');
      } else {
        // Load data silently in background
        loadDataWithFallback();
      }
    }, 500);
  });
}

/**
 * Load content immediately but data later with sample fallback
 */
function showContentFirst() {
  PERFORMANCE.track('Content-first loading started');
  
  // Hide the loading overlay
  showLoading(false);
  
  // Load sample data first for immediate content
  const sampleData = initSampleData();
  members = sampleData.members;
  events = sampleData.events;
  hydrateDerived();
  renderAll();
  PERFORMANCE.track('Initial sample data rendered');
  
  // Then try to load real data in background
  setTimeout(() => {
    if (CONFIG.SHEET_ID && !CONFIG.USE_SAMPLE_DATA) {
      loadDataSilently();
    }
  }, 2000);
}

/**
 * Load data with automatic fallback to cache or sample data
 * This ensures content is always displayed even if API calls fail
 */
async function loadDataWithFallback() {
  PERFORMANCE.track('Loading data with fallback');
  
  try {
    // Start with empty arrays
    let newMembers = [];
    let newEvents = [];
    
    // Setup a timeout for Google Sheet request
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Google Sheet request timed out')), 8000);
    });
    
    // First check if we have Google Sheet config
    const hasGoogleSheetConfig = CONFIG.SHEET_ID && (CONFIG.MEMBERS_GID || CONFIG.EVENTS_GID);
    
    // Try to load from cache first
    let cachedMembers = null;
    let cachedEvents = null;
    
    if (window.dataCache) {
      try {
        cachedMembers = await window.dataCache.get('members');
        cachedEvents = await window.dataCache.get('events');
        
        if (cachedMembers && cachedMembers.length > 0) {
          console.log(`Using ${cachedMembers.length} cached members for immediate display`);
          members = cachedMembers;
        }
        
        if (cachedEvents && cachedEvents.length > 0) {
          console.log(`Using ${cachedEvents.length} cached events for immediate display`);
          events = cachedEvents;
        }
        
        // If we have cached data, render it immediately
        if ((members.length > 0 || events.length > 0) && (!newMembers.length && !newEvents.length)) {
          hydrateDerived();
          renderAll();
          PERFORMANCE.track('Cached data rendered');
        }
      } catch (error) {
        console.warn('Failed to load from cache:', error);
      }
    }
    
    // Try to load members data with timeout
    if (hasGoogleSheetConfig) {
      try {
        // Race the fetch against the timeout
        const memberPromise = CONFIG.MEMBERS_GID ? fetchSheet(CONFIG.MEMBERS_GID) : Promise.resolve([]);
        const rawMembers = await Promise.race([memberPromise, timeoutPromise]);
        
        if (rawMembers && rawMembers.length > 0) {
          // Process each member
          newMembers = rawMembers.map(row => ({
            name: row.name || 'Unnamed Member',
            role: row.role || 'Member',
            team: row.team || '',
            avatar: row.avatar || '',
            active: row.active === 'TRUE' || row.active === true || row.active === 'true',
            added: row.added || new Date().toISOString().slice(0, 10)
          }));
          
          // Cache the loaded data
          if (window.dataCache && newMembers.length > 0) {
            window.dataCache.set('members', newMembers);
          }
          
          // Update members
          members = newMembers;
          PERFORMANCE.track('Remote members data loaded');
        }
      } catch (error) {
        console.warn('Failed to load members data:', error);
        displayConnectionStatus('Using cached or sample data (members)', 'warning');
      }
      
      // Try to load events data with timeout
      try {
        // Race the fetch against the timeout
        const eventsPromise = CONFIG.EVENTS_GID ? fetchSheet(CONFIG.EVENTS_GID) : Promise.resolve([]);
        const rawEvents = await Promise.race([eventsPromise, timeoutPromise]);
        
        if (rawEvents && rawEvents.length > 0) {
          // Process each event
          newEvents = rawEvents.map(row => ({
            date: row.date || '',
            name: row.name || row.event || 'Unnamed Event',
            team: row.team || '',
            participants: ((row.participants || '').toString().split(',') || []).map(p => p.trim()).filter(Boolean),
            activeParticipants: ((row.activeparticipants || '').toString().split(',') || []).map(p => p.trim()).filter(Boolean),
            description: row.description || ''
          }));
          
          // Cache the loaded data
          if (window.dataCache && newEvents.length > 0) {
            window.dataCache.set('events', newEvents);
          }
          
          // Update events
          events = newEvents;
          PERFORMANCE.track('Remote events data loaded');
        }
      } catch (error) {
        console.warn('Failed to load events data:', error);
        displayConnectionStatus('Using cached or sample data (events)', 'warning');
      }
    }
    
    // If we have no data at all, use sample data as last resort
    if (members.length === 0 && events.length === 0) {
      console.log('No data available, using sample data');
      const sampleData = initSampleData();
      members = sampleData.members;
      events = sampleData.events;
      PERFORMANCE.track('Sample data loaded (fallback)');
    }
    
    // Always update the display with whatever data we have
    hydrateDerived();
    renderAll();
    PERFORMANCE.track('Final data rendered');
    
    // Hide loading overlay
    showLoading(false);
  } catch (error) {
    console.error('Error in loadDataWithFallback:', error);
    
    // Last resort fallback to ensure UI is never empty
    const sampleData = initSampleData();
    members = sampleData.members;
    events = sampleData.events;
    hydrateDerived();
    renderAll();
    
    // Make sure loading is hidden
    showLoading(false);
    PERFORMANCE.track('Error fallback data loaded');
  }
}

/**
 * Modified loadData function with silent background loading
 * Doesn't show loading overlay and updates UI when complete
 */
async function loadDataSilently() {
  try {
    console.log('Loading data silently in the background...');
    PERFORMANCE.track('Silent data load started');
    
    // Start with empty arrays
    let newMembers = [];
    let newEvents = [];
    
    // Setup a timeout for Google Sheet request
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Google Sheet request timed out')), 8000);
    });
    
    // Try to load members data with timeout
    if (CONFIG.SHEET_ID && CONFIG.MEMBERS_GID) {
      try {
        // Race the fetch against the timeout
        const memberPromise = fetchSheet(CONFIG.MEMBERS_GID);
        const rawMembers = await Promise.race([memberPromise, timeoutPromise]);
        
        if (rawMembers && rawMembers.length > 0) {
          // Process each member
          newMembers = rawMembers.map(row => ({
            name: row.name || 'Unnamed Member',
            role: row.role || 'Member',
            team: row.team || '',
            avatar: row.avatar || '',
            active: row.active === 'TRUE' || row.active === true || row.active === 'true',
            added: row.added || new Date().toISOString().slice(0, 10)
          }));
          
          // Cache the loaded data
          if (window.dataCache && newMembers.length > 0) {
            window.dataCache.set('members', newMembers);
          }
        }
      } catch (error) {
        console.warn('Failed to load members data silently:', error);
      }
    }
    
    // Try to load events data with timeout
    if (CONFIG.SHEET_ID && CONFIG.EVENTS_GID) {
      try {
        // Race the fetch against the timeout
        const eventsPromise = fetchSheet(CONFIG.EVENTS_GID);
        const rawEvents = await Promise.race([eventsPromise, timeoutPromise]);
        
        if (rawEvents && rawEvents.length > 0) {
          // Process each event
          newEvents = rawEvents.map(row => ({
            date: row.date || '',
            name: row.name || row.event || 'Unnamed Event',
            team: row.team || '',
            participants: ((row.participants || '').toString().split(',') || []).map(p => p.trim()).filter(Boolean),
            activeParticipants: ((row.activeparticipants || '').toString().split(',') || []).map(p => p.trim()).filter(Boolean),
            description: row.description || ''
          }));
          
          // Cache the loaded data
          if (window.dataCache && newEvents.length > 0) {
            window.dataCache.set('events', newEvents);
          }
        }
      } catch (error) {
        console.warn('Failed to load events data silently:', error);
      }
    }
    
    // If we got data, update the display
    if (newMembers.length > 0 || newEvents.length > 0) {
      console.log(`Silent data load complete. Members: ${newMembers.length}, Events: ${newEvents.length}`);
      PERFORMANCE.track('Silent data load complete');
      
      if (newMembers.length > 0) members = newMembers;
      if (newEvents.length > 0) events = newEvents;
      
      // Update the display
      hydrateDerived();
      renderAll();
      
      displayConnectionStatus('Data updated in background', 'success');
    }
  } catch (error) {
    console.error('Error in silent data load:', error);
  }
}

/**
 * Resource loading optimization helper
 * Loads non-critical resources asynchronously after page load
 */
function loadResourcesAsync() {
  PERFORMANCE.track('Async resource loading started');
  
  // List of resource URLs to load after main content
  const deferredResources = [
    // Additional fonts
    'https://fonts.googleapis.com/css2?family=Roboto+Mono&display=swap',
    // Additional images or non-critical CSS
    // Add URLs as needed
  ];
  
  // Load resources with a delay
  setTimeout(() => {
    deferredResources.forEach(url => {
      if (url.endsWith('.css')) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = url;
        document.head.appendChild(link);
      } else if (url.endsWith('.js')) {
        const script = document.createElement('script');
        script.src = url;
        script.async = true;
        document.body.appendChild(script);
      }
    });
    
    PERFORMANCE.track('Async resources loaded');
  }, 2000); // Wait 2 seconds after page load
}

/**
 * Performance monitoring and diagnostic tools
 */
const PERF_TOOLS = {
  getLoadReport: function() {
    return {
      timing: performance.timing,
      metrics: {
        domLoaded: performance.timing.domContentLoadedEventEnd - performance.timing.navigationStart,
        fullyLoaded: performance.timing.loadEventEnd - performance.timing.navigationStart
      },
      custom: PERFORMANCE.getReport()
    };
  },
  
  showReport: function() {
    console.table(this.getLoadReport().custom);
    console.log('Navigation timing:', this.getLoadReport().metrics);
    
    // Create a visual report element
    const reportDiv = document.createElement('div');
    reportDiv.style.position = 'fixed';
    reportDiv.style.top = '10px';
    reportDiv.style.right = '10px';
    reportDiv.style.background = 'rgba(0,0,0,0.8)';
    reportDiv.style.color = '#fff';
    reportDiv.style.padding = '10px';
    reportDiv.style.borderRadius = '5px';
    reportDiv.style.zIndex = '10000';
    reportDiv.style.maxHeight = '80vh';
    reportDiv.style.overflow = 'auto';
    reportDiv.style.maxWidth = '400px';
    reportDiv.style.fontSize = '12px';
    
    // Create close button
    const closeBtn = document.createElement('button');
    closeBtn.textContent = 'Close';
    closeBtn.style.marginTop = '10px';
    closeBtn.style.padding = '5px 10px';
    closeBtn.style.background = '#333';
    closeBtn.style.border = '1px solid #666';
    closeBtn.style.borderRadius = '3px';
    closeBtn.style.color = '#fff';
    closeBtn.style.cursor = 'pointer';
    closeBtn.onclick = () => reportDiv.remove();
    
    // Build report content
    let content = '<h3>Performance Report</h3>';
    content += '<h4>Page Load Metrics</h4>';
    content += `<p>DOM Loaded: ${this.getLoadReport().metrics.domLoaded}ms</p>`;
    content += `<p>Fully Loaded: ${this.getLoadReport().metrics.fullyLoaded}ms</p>`;
    
    content += '<h4>Custom Timing</h4>';
    content += '<table style="width:100%; border-collapse: collapse;">';
    content += '<tr><th style="text-align:left; padding:3px; border-bottom:1px solid #666">Event</th><th style="text-align:right; padding:3px; border-bottom:1px solid #666">Time (ms)</th></tr>';
    
    this.getLoadReport().custom.forEach(item => {
      content += `<tr><td style="padding:3px; border-bottom:1px solid #444">${item.event}</td><td style="text-align:right; padding:3px; border-bottom:1px solid #444">${item.time}</td></tr>`;
    });
    
    content += '</table>';
    
    reportDiv.innerHTML = content;
    reportDiv.appendChild(closeBtn);
    document.body.appendChild(reportDiv);
    
    return this.getLoadReport();
  }
};

// Auto-initialize performance optimization on script load
window.addEventListener('load', function() {
  PERFORMANCE.track('Window load event');
  
  // Add performance report button
  const footer = document.querySelector('.debug-tools');
  if (footer) {
    const perfBtn = document.createElement('button');
    perfBtn.id = 'showPerfReport';
    perfBtn.textContent = 'Show Performance Report';
    perfBtn.style.padding = '5px 10px';
    perfBtn.style.background = '#333';
    perfBtn.style.color = 'white';
    perfBtn.style.border = '1px solid #666';
    perfBtn.style.borderRadius = '4px';
    perfBtn.style.cursor = 'pointer';
    
    perfBtn.addEventListener('click', function() {
      PERF_TOOLS.showReport();
    });
    
    footer.appendChild(perfBtn);
  }
});

// Export functions
window.PERFORMANCE = PERFORMANCE;
window.PERF_TOOLS = PERF_TOOLS;