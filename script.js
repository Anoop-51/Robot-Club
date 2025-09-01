/* CONFIG: Configure your data source here */
const CONFIG = {
  // Google Sheet ID and tab GIDs for data source
  SHEET_ID: "1D3klovqZqON5aLZOVkcSodEETVp3fuZI6IZDvrW1MLc",
  MEMBERS_GID: "972565157", // Using the GID from your Google Sheet
  EVENTS_GID: "972565157",  // Using the same GID for now
  API_ENDPOINT: '',
  // Debug mode - set to false for production to improve performance
  DEBUG: false,
  // Set to true to load page content first and data afterward
  PRIORITY_CONTENT: true,
  // Set to true to use local sample data instead of Google Sheets
  USE_SAMPLE_DATA: false,
  // Maximum time to wait for Google Sheet response before using fallback data
  SHEET_TIMEOUT_MS: 8000,
  // Maximum time to show loading screen before auto-hiding
  LOADING_TIMEOUT_MS: 10000
};
// Columns now support: Members: Name | Role | Team | Avatar | Active | Added
// Events: Date | Event | Team | Participants | ActiveParticipants | Description

/**
 * Robotics Club Website
 * Optimized for performance with large datasets (5000+ records)
 * 
 * Features:
 * - Efficient pagination and virtual scrolling
 * - Data caching with IndexedDB and localStorage
 * - Chunk-based loading to prevent UI freezing
 * - Optimized rendering with DOM fragments
 * - Authentication with session tokens
 * - Responsive design with mobile support
 */

/* ---------- State ---------- */
let members = [];
let events = [];
let filteredMembers = [];
let filteredEvents = [];
let teamsSet = new Set();
let yearsSet = new Set();
let loading = true;
let canvas, ctx, particles;

// Pagination managers
let membersPagination;
let eventsPagination;

/* ---------- Utility ---------- */
const qs = sel => document.querySelector(sel);
const qsa = sel => [...document.querySelectorAll(sel)];
const fmtDate = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d) ? iso : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};
const slug = s => s?.toString().trim().toLowerCase() || '';
const getInitials = name => (name.match(/\b[A-Z]/g) || ['?']).slice(0, 2).join('');

/* ---------- Sample Data ---------- */
function initSampleData() {
  console.log('Initializing sample data');
  // Sample members data
  const sampleMembers = [
    { name: "Alex Johnson", role: "Club President", team: "Leadership", avatar: "https://i.pravatar.cc/150?img=11", active: true },
    { name: "Samantha Lee", role: "Technical Lead", team: "Drone Team", avatar: "https://i.pravatar.cc/150?img=5", active: true },
    { name: "Michael Chen", role: "Software Engineer", team: "AI Vision", avatar: "https://i.pravatar.cc/150?img=12", active: true },
    { name: "Taylor Rodriguez", role: "Hardware Specialist", team: "Robot Arm", avatar: "https://i.pravatar.cc/150?img=7", active: true },
    { name: "Jamal Williams", role: "Project Manager", team: "Autonomous Vehicle", avatar: "https://i.pravatar.cc/150?img=13", active: true },
    { name: "Emily Patel", role: "Mechanical Engineer", team: "Robot Arm", avatar: "https://i.pravatar.cc/150?img=9", active: true }
  ];

  // Sample events data
  const sampleEvents = [
    { title: "Weekly Meeting", date: formatDate(new Date(Date.now() + 86400000 * 2)), type: "meeting", location: "Engineering Building E-210", description: "Regular club meeting with project updates and planning." },
    { title: "Drone Workshop", date: formatDate(new Date(Date.now() + 86400000 * 7)), type: "workshop", location: "Engineering Lab 110", description: "Hands-on workshop for drone building and programming." },
    { title: "Regional Robotics Competition", date: formatDate(new Date(Date.now() + 86400000 * 30)), type: "competition", location: "City Convention Center", description: "Annual regional robotics competition with teams from across the state." },
    { title: "Industry Guest Speaker", date: formatDate(new Date(Date.now() + 86400000 * 14)), type: "special", location: "Lecture Hall 220", description: "Special presentation from industry expert on AI in robotics." }
  ];

  // Create Member objects
  const members = sampleMembers.map(data => new Member(data));

  // Create Event objects
  const events = sampleEvents.map(data => new Event(data));

  // Save to local storage
  saveToStorage('members', members);
  saveToStorage('events', events);

  // Display connection status message
  displayConnectionStatus('Using sample data (Google Sheet connection not available)', 'warning');

  // Helper function to format date
  function formatDate(date) {
    return date.toISOString().split('T')[0];
  }

  return { members, events };
}

/* Google Sheet Test Function */
async function testGoogleSheet() {
  try {
    displayConnectionStatus('Testing Google Sheet connection...', 'warning');
    console.log(`Testing sheet connection with ID: ${CONFIG.SHEET_ID}, GID: ${CONFIG.MEMBERS_GID}`);

    const url = `https://docs.google.com/spreadsheets/d/${CONFIG.SHEET_ID}/gviz/tq?gid=${CONFIG.MEMBERS_GID}&tqx=out:json`;
    console.log('Testing URL:', url);

    const res = await fetch(url, {
      cache: 'no-store',
      headers: {
        'Accept': 'application/json',
      },
      mode: 'cors',
      redirect: 'follow'
    });

    if (!res.ok) {
      console.error(`Sheet fetch failed: ${res.status} ${res.statusText}`);
      displayConnectionStatus(`Connection failed: ${res.status} ${res.statusText}`, 'error');
      return null;
    }

    const text = await res.text();
    console.log('Response received, length:', text.length);
    console.log('Response preview:', text.substring(0, 100));

    // Find the actual JSON data in the response
    const startIndex = text.indexOf('{');
    const endIndex = text.lastIndexOf('}') + 1;

    if (startIndex === -1 || endIndex === 0) {
      console.error('Invalid response format');
      displayConnectionStatus('Invalid response format', 'error');
      return null;
    }

    // Extract the JSON part
    const jsonText = text.substring(startIndex, endIndex);
    console.log('JSON part found, length:', jsonText.length);

    const json = JSON.parse(jsonText);
    console.log("Sheet data parsed successfully:", json);

    if (json && json.table && json.table.rows) {
      displayConnectionStatus(`Success! Found ${json.table.rows.length} rows`, 'success');
    } else {
      displayConnectionStatus('Connected but no data found', 'warning');
    }

    return json;
  } catch (err) {
    console.error("Error in test sheet connection:", err);
    displayConnectionStatus(`Error: ${err.message}`, 'error');
    return null;
  }
}


/* ---------- Google Sheet Fetch ---------- */
async function fetchSheet(gid) {
  try {
    console.log(`Fetching sheet data from gid: ${gid}`);
    const url = `https://docs.google.com/spreadsheets/d/${CONFIG.SHEET_ID}/gviz/tq?gid=${gid}&tqx=out:json`;

    displayConnectionStatus('Connecting to Google Sheet...', 'warning');

    console.log(`Requesting URL: ${url}`);

    // Create a timeout promise that rejects after 8 seconds
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Google Sheet request timed out after 8 seconds')), 8000);
    });

    // Race the fetch against the timeout
    const res = await Promise.race([
      fetch(url, {
        cache: 'no-store',
        headers: {
          'Accept': 'application/json',
        },
        mode: 'cors',
        redirect: 'follow',
        // Set highest priority for the request
        priority: 'high'
      }),
      timeoutPromise
    ]);

    if (!res.ok) {
      displayConnectionStatus(`Failed to connect: ${res.status} ${res.statusText}`, 'error');
      throw new Error(`Failed to fetch: ${res.status} ${res.statusText}`);
    }

    const text = await res.text();

    console.log('Received response, processing...');
    if (CONFIG.DEBUG) {
      console.log('Response text prefix:', text.substring(0, 100) + '...');
    }

    // Google Sheets API returns JSON with a prefix we need to remove
    // Usually something like "/*O_o*/google.visualization.Query.setResponse({"
    let jsonText = text;

    // Find the first '{' character and the last '}' character
    const startIndex = text.indexOf('{');
    const endIndex = text.lastIndexOf('}') + 1;

    if (startIndex === -1 || endIndex === 0) {
      displayConnectionStatus('Invalid response from Google Sheet', 'error');
      console.error('Failed to find JSON in response. Text received:', text.substring(0, 200));
      throw new Error('Invalid response format from Google Sheets API');
    }

    // Extract the JSON part
    jsonText = text.substring(startIndex, endIndex);

    if (CONFIG.DEBUG) {
      console.log('Extracted JSON:', jsonText.substring(0, 100) + '...');
    }

    console.log('Parsing response JSON');
    const json = JSON.parse(jsonText);

    if (!json.table || !json.table.cols || !json.table.rows) {
      displayConnectionStatus('Unexpected data structure from Google Sheet', 'error');
      throw new Error('Unexpected response structure from Google Sheets API');
    }

    displayConnectionStatus('Connected to Google Sheet successfully', 'success');

    // Map column headers to their slugified names
    const cols = json.table.cols.map(c => slug(c.label));
    console.log('Column headers:', cols);

    // Process each row
    return json.table.rows.map(r => {
      const obj = {};
      if (r.c) {
        r.c.forEach((cell, i) => {
          // Safely extract cell value
          obj[cols[i]] = cell && cell.v !== undefined ? cell.v : '';
        });
      }
      return obj;
    });
  } catch (error) {
    console.error('Error fetching Google Sheet data:', error);
    displayConnectionStatus(`Google Sheet error: ${error.message}`, 'error');
    return []; // Return empty array on error
  }
}

/* ---------- Data Load ---------- */
async function loadData() {
  try {
    showLoading(true);
    console.log('Starting data load process...');

    // Start with empty arrays
    members = [];
    events = [];

    // First check if we have Google Sheet config
    const hasGoogleSheetConfig = CONFIG.SHEET_ID && (CONFIG.MEMBERS_GID || CONFIG.EVENTS_GID);

    // Try to load from cache first if Google Sheet is not configured
    let cachedMembers = null;
    let cachedEvents = null;

    if (window.dataCache) {
      cachedMembers = await window.dataCache.get('members');
      cachedEvents = await window.dataCache.get('events');
    }

    // Load members data
    console.log('Loading members data...');
    if (CONFIG.SHEET_ID && CONFIG.MEMBERS_GID) {
      try {
        // Load data in chunks from Google Sheets
        await loadMembersInChunks();

        // Cache the loaded data
        if (window.dataCache && members.length > 0) {
          console.log(`Caching ${members.length} members...`);
          window.dataCache.set('members', members);
        }
      } catch (error) {
        console.warn('Failed to load members data from Google Sheets:', error);

        // Fall back to cache if available
        if (cachedMembers && cachedMembers.length > 0) {
          console.log('Falling back to cached members data');
          members = cachedMembers;
        }
      }
    } else if (cachedMembers && cachedMembers.length > 0) {
      // Use cached data if Google Sheet is not configured
      members = cachedMembers;
      console.log('Loaded members from cache:', members.length);
    }

    // Load events data
    console.log('Loading events data...');
    if (CONFIG.SHEET_ID && CONFIG.EVENTS_GID) {
      try {
        // Load events data in chunks from Google Sheets
        await loadEventsInChunks();

        // Cache the loaded data
        if (window.dataCache && events.length > 0) {
          console.log(`Caching ${events.length} events...`);
          window.dataCache.set('events', events);
        }
      } catch (error) {
        console.warn('Failed to load events data from Google Sheets:', error);

        // Fall back to cache if available
        if (cachedEvents && cachedEvents.length > 0) {
          console.log('Falling back to cached events data');
          events = cachedEvents;
        }
      }
    } else if (cachedEvents && cachedEvents.length > 0) {
      // Use cached data if Google Sheet is not configured
      events = cachedEvents;
      console.log('Loaded events from cache:', events.length);
    }

    // If using API endpoint
    if (CONFIG.API_ENDPOINT) {
      try {
        const response = await fetch(`${CONFIG.API_ENDPOINT}/data`);
        const data = await response.json();

        if (data.members) {
          members = data.members;
          // Cache the loaded data
          if (window.dataCache) {
            window.dataCache.set('members', members);
          }
        }

        if (data.events) {
          events = data.events;
          // Cache the loaded data
          if (window.dataCache) {
            window.dataCache.set('events', events);
          }
        }
      } catch (error) {
        console.warn('Failed to load API data:', error);
      }
    }

    // If we have no data, load sample data
    if (members.length === 0 && events.length === 0) {
      console.log('No data found, loading sample data...');
      const sampleData = initSampleData();
      members = sampleData.members;
      events = sampleData.events;
    }

    hydrateDerived();
    renderAll();
  } catch (e) {
    console.warn('Data loading failed', e);

    console.log('Loading sample data due to error...');
    const sampleData = initSampleData();
    members = sampleData.members;
    events = sampleData.events;

    hydrateDerived();
    renderAll();
  } finally {
    showLoading(false);
  }
}

/**
 * Load members data in chunks to prevent UI freezing
 */
async function loadMembersInChunks() {
  try {
    console.log('Loading members data from Google Sheets...');
    const response = await fetchSheet(CONFIG.MEMBERS_GID);

    if (!response || !response.table || !response.table.rows) {
      console.error('Invalid members data received', response);
      return;
    }

    // Extract rows from the table
    const rows = response.table.rows;
    console.log(`Retrieved ${rows.length} rows from Google Sheets`);

    // Extract column headers from the response
    const columns = response.table.cols.map(col => col.label?.toLowerCase() || '');
    console.log('Sheet columns:', columns);

    // Map Google Sheet data to our format
    const rawMembers = rows.map(row => {
      if (!row.c) return null;

      const memberData = {};
      columns.forEach((colName, index) => {
        // Skip empty column names
        if (!colName) return;

        // Extract cell value safely
        const cell = row.c[index];
        memberData[colName] = cell && cell.v !== undefined ? cell.v : '';
      });

      return memberData;
    }).filter(member => member !== null);

    console.log(`Processed ${rawMembers.length} members from Google Sheets`);

    // Process in chunks of 500 members
    const chunkSize = 500;
    const totalChunks = Math.ceil(rawMembers.length / chunkSize);

    for (let i = 0; i < totalChunks; i++) {
      const start = i * chunkSize;
      const end = start + chunkSize;
      const chunk = rawMembers.slice(start, end);

      console.log(`Processing chunk ${i + 1}/${totalChunks} of members (${chunk.length} items)`);

      // Process each member in the chunk
      chunk.forEach(m => {
        // Verify we have valid data before adding
        if (m && (m.name || m.role)) {
          members.push({
            name: m.name || 'Unnamed Member',
            role: m.role || 'Member',
            team: m.team || '',
            avatar: m.avatar || '',
            active: m.active === 'TRUE' || m.active === true || m.active === 'true',
            added: m.added || new Date().toISOString().slice(0, 10)
          });
        }
      });

      // Allow UI to update between chunks
      if (i < totalChunks - 1) {
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }

    console.log(`Successfully loaded ${members.length} members`);
  } catch (error) {
    console.error('Error loading members data:', error);
    // If loading fails, we'll keep the members array as initialized (empty)
  }
}

/**
 * Load events data in chunks to prevent UI freezing
 */
async function loadEventsInChunks() {
  try {
    console.log('Loading events data from Google Sheets...');
    const response = await fetchSheet(CONFIG.EVENTS_GID);

    if (!response || !response.table || !response.table.rows) {
      console.error('Invalid events data received', response);
      return;
    }

    // Extract rows from the table
    const rows = response.table.rows;
    console.log(`Retrieved ${rows.length} rows from Google Sheets`);

    // Extract column headers from the response
    const columns = response.table.cols.map(col => col.label?.toLowerCase() || '');
    console.log('Sheet columns:', columns);

    // Map Google Sheet data to our format
    const rawEvents = rows.map(row => {
      if (!row.c) return null;

      const eventData = {};
      columns.forEach((colName, index) => {
        // Skip empty column names
        if (!colName) return;

        // Extract cell value safely
        const cell = row.c[index];
        eventData[colName] = cell && cell.v !== undefined ? cell.v : '';
      });

      return eventData;
    }).filter(event => event !== null);

    console.log(`Processed ${rawEvents.length} events from Google Sheets`);

    // Process in chunks of 500 events
    const chunkSize = 500;
    const totalChunks = Math.ceil(rawEvents.length / chunkSize);

    for (let i = 0; i < totalChunks; i++) {
      const start = i * chunkSize;
      const end = start + chunkSize;
      const chunk = rawEvents.slice(start, end);

      console.log(`Processing chunk ${i + 1}/${totalChunks} of events (${chunk.length} items)`);

      // Process each event in the chunk
      chunk.forEach(e => {
        // Verify we have valid data before adding
        if (e && (e.name || e.event || e.date)) {
          events.push({
            date: e.date || '',
            name: e.name || e.event || 'Unnamed Event',
            team: e.team || '',
            participants: ((e.participants || '').toString().split(',') || []).map(p => p.trim()).filter(Boolean),
            activeParticipants: ((e.activeparticipants || '').toString().split(',') || []).map(p => p.trim()).filter(Boolean),
            description: e.description || ''
          });
        }
      });

      // Allow UI to update between chunks
      if (i < totalChunks - 1) {
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }

    console.log(`Successfully loaded ${events.length} events`);
  } catch (error) {
    console.error('Error loading events data:', error);
    // If loading fails, we'll keep the events array as initialized (empty)
  }
}



/* ---------- Derived Data ---------- */
/**
 * Display connection status for debugging
 * @param {string} status - Status message to display
 * @param {string} type - Type of status: 'success', 'error', or 'warning'
 */
function displayConnectionStatus(status, type = 'success') {
  // Create status element if it doesn't exist
  let statusEl = document.getElementById('connectionStatus');
  if (!statusEl) {
    statusEl = document.createElement('div');
    statusEl.id = 'connectionStatus';
    statusEl.style.position = 'fixed';
    statusEl.style.bottom = '10px';
    statusEl.style.right = '10px';
    statusEl.style.padding = '8px 12px';
    statusEl.style.borderRadius = '4px';
    statusEl.style.fontSize = '14px';
    statusEl.style.zIndex = '1000';
    statusEl.style.transition = 'opacity 0.3s ease';
    document.body.appendChild(statusEl);
  }

  // Set colors based on type
  if (type === 'success') {
    statusEl.style.backgroundColor = '#4CAF50';
    statusEl.style.color = 'white';
  } else if (type === 'error') {
    statusEl.style.backgroundColor = '#F44336';
    statusEl.style.color = 'white';
  } else if (type === 'warning') {
    statusEl.style.backgroundColor = '#FF9800';
    statusEl.style.color = 'white';
  }

  // Set the message
  statusEl.textContent = status;

  // Show the status
  statusEl.style.opacity = '1';

  // Auto-hide after 5 seconds unless it's an error
  if (type !== 'error') {
    setTimeout(() => {
      statusEl.style.opacity = '0';
    }, 5000);
  }
}

function hydrateDerived() {
  teamsSet = new Set(members.filter(m => m.team).map(m => m.team));
  yearsSet = new Set(events.filter(e => e.date).map(e => new Date(e.date).getFullYear()).filter(y => !isNaN(y)));
  filteredMembers = [...members];
  filteredEvents = [...events].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

/* ---------- Rendering: Members ---------- */
function renderMembers() {
  const grid = qs('#membersGrid');
  const empty = qs('#noMembers');
  const paginationContainer = qs('#membersPagination');

  if (!grid) return;

  // Initialize pagination if needed
  if (!membersPagination) {
    const pageSize = parseInt(qs('#memberPageSize')?.value || 20);
    membersPagination = new PaginationManager({
      pageSize,
      scrollToTopOnPageChange: true,
      containerElement: document.getElementById('members')
    });
  }

  if (!filteredMembers.length) {
    grid.innerHTML = '';
    empty.classList.remove('hidden');
    paginationContainer.innerHTML = '';
  } else {
    empty.classList.add('hidden');

    // Render with pagination
    membersPagination.update(filteredMembers);

    // The renderMembersList function is called by pagination manager
    if (!membersPagination.renderCallback) {
      membersPagination.init(filteredMembers, renderMembersList, paginationContainer);
    }
  }

  populateTeamFilter();
}

/**
 * Render a subset of members (used by pagination)
 * @param {Array} membersToRender - The members to display on current page
 */
function renderMembersList(membersToRender) {
  const grid = qs('#membersGrid');
  if (!grid) return;

  grid.innerHTML = membersToRender.map(m => `
    <article class="member-card" data-team="${slug(m.team)}">
      <div class="member-top">
        <div class="avatar">${m.avatar ? `<img src="${m.avatar}" alt="${m.name}" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;">` : (m.name.match(/\b[A-Z]/g) || ['?']).slice(0, 2).join('')}</div>
        <div>
          <h3 class="mem-name">${m.name}</h3>
          <div class="mem-role">${m.role}</div>
          <div class="tag-row">
            ${m.team ? `<span class="tag">${m.team}</span>` : ''}
            ${m.active ? `<span class="badge-active">ACTIVE</span>` : ''}
          </div>
        </div>
      </div>
      <div class="member-footer">
        <span class="meta">${m.added || ''}</span>
        <span class="badge">${m.role.split(/\s+/)[0]}</span>
      </div>
    </article>
  `).join('');
}

/* ---------- Rendering: Events ---------- */
function renderEvents() {
  const list = qs('#eventsList');
  const empty = qs('#noEvents');
  const paginationContainer = qs('#eventsPagination');

  if (!list) return;

  // Initialize pagination if needed
  if (!eventsPagination) {
    const pageSize = parseInt(qs('#eventPageSize')?.value || 20);
    eventsPagination = new PaginationManager({
      pageSize,
      scrollToTopOnPageChange: true,
      containerElement: document.getElementById('events')
    });
  }

  if (!filteredEvents.length) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
    paginationContainer.innerHTML = '';
  } else {
    empty.classList.add('hidden');

    // Render with pagination
    eventsPagination.update(filteredEvents);

    // The renderEventsList function is called by pagination manager
    if (!eventsPagination.renderCallback) {
      eventsPagination.init(filteredEvents, renderEventsList, paginationContainer);
    }
  }

  populateYearFilter();
}

/**
 * Render a subset of events (used by pagination)
 * @param {Array} eventsToRender - The events to display on current page
 */
function renderEventsList(eventsToRender) {
  const list = qs('#eventsList');
  if (!list) return;

  list.innerHTML = eventsToRender.map(e => {
    const upcoming = e.date && new Date(e.date) >= new Date(new Date().toDateString());
    const actives = new Set(e.activeParticipants || []);
    return `
    <div class="event-item" data-year="${e.date ? new Date(e.date).getFullYear() : ''}">
      <div class="event-head">
        <span class="event-date">${fmtDate(e.date)}</span>
        <div class="right-group">
          ${upcoming ? `<span class="upcoming-flag">UPCOMING</span>` : ''}
          ${e.team ? `<span class="event-team">${e.team}</span>` : ''}
        </div>
      </div>
      <h4 class="event-title">${e.name}</h4>
      ${e.participants && e.participants.length ? `
        <div class="event-participants">
          ${e.participants.map(p => `<span class="pill ${actives.has(p) ? 'pill-active' : ''}">${p}</span>`).join('')}
        </div>` : ''}
      ${e.description ? `<p class="event-desc">${e.description}</p>` : ''}
    </div>`;
  }).join('');
}

/* ---------- Filters ---------- */
function populateTeamFilter() {
  const sel = qs('#teamFilter');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = `<option value="">All Teams</option>` +
    [...teamsSet].sort().map(t => `<option value="${t}">${t}</option>`).join('');
  if ([...teamsSet].includes(current)) sel.value = current;
}
function populateYearFilter() {
  const sel = qs('#yearFilter');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = `<option value="">All Years</option>` +
    [...yearsSet].sort((a, b) => b - a).map(y => `<option value="${y}">${y}</option>`).join('');
  if ([...yearsSet].includes(+current)) sel.value = current;
}

function applyMemberFilters() {
  const term = slug(qs('#memberSearch').value);
  const team = slug(qs('#teamFilter').value);
  const activeOnly = qs('#activeOnly')?.checked;
  filteredMembers = members.filter(m =>
    (!term || [m.name, m.role, m.team].some(v => slug(v).includes(term))) &&
    (!team || slug(m.team) === team) &&
    (!activeOnly || m.active)
  );
  renderMembers();
}
function applyEventFilters() {
  const term = slug(qs('#eventSearch').value);
  const year = qs('#yearFilter').value;
  filteredEvents = events.filter(e =>
    (!term || [e.name, e.team, e.description, ...(e.participants || [])].some(v => slug(v).includes(term))) &&
    (!year || (e.date && new Date(e.date).getFullYear().toString() === year))
  ).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  renderEvents();
}

/* ---------- Forms ---------- */

function initMemberForm() {
  const dlg = qs('#memberDialog');
  const openBtn = qs('#openMemberForm');
  const form = qs('#memberForm');
  if (!dlg || !openBtn || !form) return;

  // Only open form if authenticated as admin
  openBtn.addEventListener('click', () => {
    if (typeof isAdminAuthenticated === 'function' && isAdminAuthenticated()) {
      dlg.showModal();
    } else {
      // Show admin login modal instead
      const passwordModal = qs('#passwordModal');
      if (passwordModal) {
        passwordModal.showModal();
        alert('Please login as admin to add or edit members.');
      } else {
        alert('Admin authentication required to perform this action.');
      }
    }
  });

  form.querySelectorAll('[data-close]').forEach(b =>
    b.addEventListener('click', () => dlg.close())
  );

  form.addEventListener('submit', e => {
    e.preventDefault();

    // Check admin authentication
    if (typeof isAdminAuthenticated !== 'function' || !isAdminAuthenticated()) {
      alert('Admin authentication required to add members.');
      dlg.close();
      return;
    }

    const fd = new FormData(form);
    const status = qs('#memberFormStatus');

    // Create member object from form data
    const member = {
      name: fd.get('name'),
      role: fd.get('role'),
      team: fd.get('team'),
      avatar: fd.get('avatar'),
      active: fd.get('active') ? true : false,
      added: new Date().toISOString().slice(0, 10)
    };

    // Add member to the members array (at the beginning for better UX)
    members.unshift(member);

    // Update the team filter options if this is a new team
    if (member.team && !teamsSet.has(member.team)) {
      teamsSet.add(member.team);
      populateTeamFilter();
    }

    // Efficiently update filtered members without full rehydration
    filteredMembers.unshift(member);

    // Update pagination to show the first page with the new member
    if (membersPagination) {
      membersPagination.currentPage = 1;
      membersPagination.update(filteredMembers);
    } else {
      renderMembers();
    }

    // Show status
    status.textContent = 'Member added successfully!';

    // Reset form after a delay
    setTimeout(() => {
      form.reset();
      status.textContent = '';
      dlg.close();
    }, 1500);
  });
}

function initEventForm() {
  const dlg = qs('#eventDialog');
  const openBtn = qs('#openEventForm');
  const form = qs('#eventForm');
  if (!dlg || !openBtn || !form) return;

  // Only open form if authenticated as admin
  openBtn.addEventListener('click', () => {
    if (typeof isAdminAuthenticated === 'function' && isAdminAuthenticated()) {
      dlg.showModal();
    } else {
      // Show admin login modal instead
      const passwordModal = qs('#passwordModal');
      if (passwordModal) {
        passwordModal.showModal();
        alert('Please login as admin to add or edit events.');
      } else {
        alert('Admin authentication required to perform this action.');
      }
    }
  });

  form.querySelectorAll('[data-close]').forEach(b =>
    b.addEventListener('click', () => dlg.close())
  );

  form.addEventListener('submit', e => {
    e.preventDefault();

    // Check admin authentication
    if (typeof isAdminAuthenticated !== 'function' || !isAdminAuthenticated()) {
      alert('Admin authentication required to add events.');
      dlg.close();
      return;
    }

    const fd = new FormData(form);
    const status = qs('#eventFormStatus');

    // Create event object from form data
    const event = {
      date: fd.get('date'),
      name: fd.get('name'),
      team: fd.get('team'),
      participants: fd.get('participants').split(',').map(p => p.trim()).filter(Boolean),
      activeParticipants: fd.get('activeParticipants').split(',').map(p => p.trim()).filter(Boolean),
      description: fd.get('description')
    };

    // Add event to the events array (at the beginning for better UX)
    events.unshift(event);

    // Update year filter options if this is a new year
    if (event.date) {
      const year = new Date(event.date).getFullYear();
      if (!isNaN(year) && !yearsSet.has(year)) {
        yearsSet.add(year);
        populateYearFilter();
      }
    }

    // Efficiently update filtered events without full rehydration
    filteredEvents.unshift(event);
    filteredEvents.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    // Update pagination to show the first page with the new event
    if (eventsPagination) {
      eventsPagination.currentPage = 1;
      eventsPagination.update(filteredEvents);
    } else {
      renderEvents();
    }

    // Show status
    status.textContent = 'Event added successfully!';

    // Reset form after a delay
    setTimeout(() => {
      form.reset();
      status.textContent = '';
      dlg.close();
    }, 1500);
  });
}

/* ---------- Theme Toggle ---------- */
function initTheme() {
  const btn = qs('#themeToggle');
  if (!btn) return;
  const setIcon = () => btn.textContent = document.documentElement.dataset.theme === 'light' ? '🌙' : '☀️';
  btn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('ww-theme', next);
    setIcon();
  });
  setIcon();
}

/* ---------- Canvas FX (Simple Particles) ---------- */
function initCanvas() {
  canvas = document.getElementById('fx-canvas');
  if (!canvas) return;
  ctx = canvas.getContext('2d');

  // Set up resize handling
  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resize();
  window.addEventListener('resize', resize);

  // Generate particles
  particles = Array.from({ length: innerWidth < 600 ? 80 : 150 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: Math.random() * 2.5 + 0.5,
    vx: (Math.random() - 0.5) * 0.3,
    vy: (Math.random() - 0.5) * 0.3,
    h: [210, 225, 240][Math.floor(Math.random() * 3)], // Use blue, indigo color palette
    baseH: [210, 225, 240][Math.floor(Math.random() * 3)],
    alpha: Math.random() * 0.5 + 0.3,
    pulse: Math.random() * 0.03 + 0.01
  }));

  // Mouse interaction
  let mouse = { x: null, y: null, radius: 120 };

  canvas.addEventListener('mousemove', (e) => {
    mouse.x = e.x;
    mouse.y = e.y;
  });

  canvas.addEventListener('mouseleave', () => {
    mouse.x = null;
    mouse.y = null;
  });

  function tick() {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    particles.forEach(p => {
      // Update position
      p.x += p.vx;
      p.y += p.vy;

      // Bounce off walls
      if (p.x < 0 || p.x > canvas.width) p.vx *= -1;
      if (p.y < 0 || p.y > canvas.height) p.vy *= -1;

      // Pulsing effect
      p.r = p.r + Math.sin(Date.now() * p.pulse) * 0.1;

      // Mouse interaction
      if (mouse.x !== null && mouse.y !== null) {
        const dx = mouse.x - p.x;
        const dy = mouse.y - p.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance < mouse.radius) {
          const angle = Math.atan2(dy, dx);
          const force = (mouse.radius - distance) / mouse.radius;

          // Repel particles from mouse
          p.vx -= Math.cos(angle) * force * 0.02;
          p.vy -= Math.sin(angle) * force * 0.02;

          // Change color when near mouse
          p.h = p.baseH + 30;
          p.alpha = 0.8;
        } else {
          // Gradually return to base color
          p.h = p.baseH;
          p.alpha = Math.max(p.alpha - 0.01, 0.3);
        }
      }

      // Limit velocity
      const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      if (speed > 1.5) {
        p.vx = (p.vx / speed) * 1.5;
        p.vy = (p.vy / speed) * 1.5;
      }

      // Draw particle
      ctx.beginPath();
      ctx.fillStyle = `hsla(${p.h}, 100%, 60%, ${p.alpha})`;
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();

      // Add glow effect
      ctx.shadowBlur = 8;
      ctx.shadowColor = `hsla(${p.h}, 100%, 60%, 0.5)`;
    });

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

/* ---------- Misc UI ---------- */
function showLoading(state) {
  const el = qs('#loading');
  if (!el) return;

  if (state) {
    el.style.display = 'flex';
    el.style.opacity = '1';

    // Always ensure the loader will hide after max 10 seconds
    if (!el._timeoutSet) {
      el._timeoutSet = true;
      setTimeout(() => {
        el.style.opacity = '0';
        setTimeout(() => {
          if (el.parentNode) el.parentNode.removeChild(el);
        }, 600);
      }, 10000);
    }
  } else {
    el.style.opacity = '0';
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 600);
  }
}
function initNav() {
  const burger = qs('#hamburger');
  const menu = qs('#navMenu');
  burger?.addEventListener('click', () => {
    burger.classList.toggle('active');
    menu.classList.toggle('open');
  });
  qsa('.nav-link').forEach(a => {
    a.addEventListener('click', () => {
      burger.classList.remove('active');
      menu.classList.remove('open');
      qsa('.nav-link').forEach(l => l.classList.remove('active'));
      a.classList.add('active');
    });
  });
}
function initBackTop() {
  const btn = qs('#backTop');
  window.addEventListener('scroll', () => {
    if (scrollY > 600) btn.classList.add('show'); else btn.classList.remove('show');
  });
  btn.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));
}
const SCRIPT_URL = "https://script.google.com/a/macros/knu.edu.in/s/AKfycbxOFefMWmDMi_uYuUN-Inm01-3YFTZdxq3sHid-lg6St6J9XfQYCnafGWKoefwchwDsAQ/exec";

document.getElementById("contactForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const form = e.target;
  const data = {
    name: form.name.value,
    email: form.email.value,
    msg: form.msg.value
  };

  document.getElementById("contactStatus").innerText = "Sending...";

  try {
    const res = await fetch(SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify(data),
      headers: { "Content-Type": "application/json" }
    });
    const result = await res.json();

    if (result.status === "success") {
      document.getElementById("contactStatus").innerText = "Message sent!";
      form.reset();
    } else {
      document.getElementById("contactStatus").innerText = "Error!";
    }
  } catch (err) {
    // document.getElementById("contactStatus").innerText = "Network error!";
  }
});

// function initContactForm() {
//   const form = qs('#contactForm');
//   if (!form) return;

//   const status = qs('#contactStatus');

//   form.addEventListener('submit', e => {
//     e.preventDefault();
//     status.textContent = 'Sending message...';

// Simulate message sending
//     setTimeout(() => {
//       status.textContent = 'Message sent successfully!';
//       form.reset();

//       setTimeout(() => {
//         status.textContent = '';
//       }, 3000);
//     }, 1000);
//   });
// }

/* ---------- Render All ---------- */
function renderAll() {
  renderMembers();
  renderEvents();
}

/* ---------- Events / Listeners ---------- */
function initFilters() {
  qs('#memberSearch')?.addEventListener('input', applyMemberFilters);
  qs('#teamFilter')?.addEventListener('change', applyMemberFilters);
  qs('#activeOnly')?.addEventListener('change', applyMemberFilters);
  qs('#memberPageSize')?.addEventListener('change', (e) => {
    if (membersPagination) {
      membersPagination.config.pageSize = parseInt(e.target.value);
      membersPagination.update(filteredMembers);
    }
  });

  qs('#eventSearch')?.addEventListener('input', applyEventFilters);
  qs('#yearFilter')?.addEventListener('change', applyEventFilters);
  qs('#eventPageSize')?.addEventListener('change', (e) => {
    if (eventsPagination) {
      eventsPagination.config.pageSize = parseInt(e.target.value);
      eventsPagination.update(filteredEvents);
    }
  });

  // Refresh buttons should clear cache and reload
  qs('#refreshMembers')?.addEventListener('click', async (e) => {
    e.preventDefault();

    // Check admin authentication
    if (typeof isAdminAuthenticated !== 'function' || !isAdminAuthenticated()) {
      // Show admin login modal
      const passwordModal = qs('#passwordModal');
      if (passwordModal) {
        passwordModal.showModal();
        alert('Please login as admin to refresh member data.');
      } else {
        alert('Admin authentication required to perform this action.');
      }
      return;
    }

    // Show loading indicator
    showLoading(true);
    displayConnectionStatus('Refreshing member data...', 'warning');

    // Clear any cached data
    if (window.dataCache) {
      await window.dataCache.remove('members');
    }

    // Reset members array
    members = [];

    // Try to load fresh data from Google Sheet
    if (CONFIG.SHEET_ID && CONFIG.MEMBERS_GID) {
      try {
        const data = await fetchSheet(CONFIG.MEMBERS_GID);
        if (data && data.length > 0) {
          // Process the member data
          members = data.map(row => {
            return new Member({
              name: row.name,
              role: row.role,
              team: row.team,
              avatar: row.avatar,
              active: String(row.active).toLowerCase() === 'true'
            });
          });

          // Save to cache
          if (window.dataCache) {
            window.dataCache.set('members', members);
          }

          displayConnectionStatus('Member data refreshed successfully', 'success');
        } else {
          displayConnectionStatus('No member data found', 'warning');
          // If no data, use sample data
          if (members.length === 0) {
            const sampleData = initSampleData();
            members = sampleData.members;
          }
        }
      } catch (error) {
        console.error('Error refreshing members data:', error);
        displayConnectionStatus(`Failed to refresh: ${error.message}`, 'error');

        // Use sample data on error
        const sampleData = initSampleData();
        members = sampleData.members;
      }
    } else {
      displayConnectionStatus('Google Sheet not configured', 'warning');
      // Use sample data if no Sheet ID
      const sampleData = initSampleData();
      members = sampleData.members;
    }

    // Update display
    hydrateDerived();
    renderAll();
    showLoading(false);
  });

  qs('#refreshEvents')?.addEventListener('click', async (e) => {
    e.preventDefault();

    // Check admin authentication
    if (typeof isAdminAuthenticated !== 'function' || !isAdminAuthenticated()) {
      // Show admin login modal
      const passwordModal = qs('#passwordModal');
      if (passwordModal) {
        passwordModal.showModal();
        alert('Please login as admin to refresh event data.');
      } else {
        alert('Admin authentication required to perform this action.');
      }
      return;
    }

    // Show loading indicator
    showLoading(true);
    displayConnectionStatus('Refreshing event data...', 'warning');

    // Clear any cached data
    if (window.dataCache) {
      await window.dataCache.remove('events');
    }

    // Reset events array
    events = [];

    // Try to load fresh data from Google Sheet
    if (CONFIG.SHEET_ID && CONFIG.EVENTS_GID) {
      try {
        const data = await fetchSheet(CONFIG.EVENTS_GID);
        if (data && data.length > 0) {
          // Process the event data
          events = data.map(row => {
            return new Event({
              title: row.title || row.event,
              date: row.date,
              type: row.type,
              location: row.location,
              description: row.description
            });
          });

          // Save to cache
          if (window.dataCache) {
            window.dataCache.set('events', events);
          }

          displayConnectionStatus('Event data refreshed successfully', 'success');
        } else {
          displayConnectionStatus('No event data found', 'warning');
          // If no data, use sample data
          if (events.length === 0) {
            const sampleData = initSampleData();
            events = sampleData.events;
          }
        }
      } catch (error) {
        console.error('Error refreshing events data:', error);
        displayConnectionStatus(`Failed to refresh: ${error.message}`, 'error');

        // Use sample data on error
        const sampleData = initSampleData();
        events = sampleData.events;
      }
    } else {
      displayConnectionStatus('Google Sheet not configured', 'warning');
      // Use sample data if no Sheet ID
      const sampleData = initSampleData();
      events = sampleData.events;
    }

    // Update display
    hydrateDerived();
    renderAll();
    showLoading(false);
  });
}

/**
 * Initialize FAQ toggles
 */
function initFAQ() {
  const faqItems = document.querySelectorAll('.faq-item');

  faqItems.forEach(item => {
    const question = item.querySelector('.faq-question');

    question.addEventListener('click', () => {
      // Close all other open FAQ items
      faqItems.forEach(otherItem => {
        if (otherItem !== item && otherItem.classList.contains('active')) {
          otherItem.classList.remove('active');
          otherItem.querySelector('.faq-toggle').textContent = '+';
        }
      });

      // Toggle the clicked item
      const isActive = item.classList.toggle('active');
      const toggleIcon = item.querySelector('.faq-toggle');

      toggleIcon.textContent = isActive ? '-' : '+';
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  console.log('DOM loaded, initializing UI components...');
  const startTime = performance.now();

  // Track performance data if available
  if (window.PERFORMANCE) {
    window.PERFORMANCE.track('DOMContentLoaded in script.js');
  }

  qs('#year').textContent = new Date().getFullYear();

  // Use performance optimized loading if available
  if (typeof initPriorityLoading === 'function') {
    // Let the performance.js handle the loading sequence
    initPriorityLoading();
  } else {
    // Fallback to original loading sequence

    // First priority: Initialize core UI components
    initTheme();
    initNav();
    initFAQ(); // Initialize FAQ section
    initBackTop();

    // Only initialize canvas on main page with slight delay for better performance
    if (document.getElementById('fx-canvas')) {
      setTimeout(() => {
        initCanvas();
      }, 100);
    }

    // Second priority: Initialize forms and filters
    setTimeout(() => {
      initContactForm();
      initMemberForm();
      initEventForm();
      initFilters();
    }, 100);

    // Third priority: Initialize content resources
    setTimeout(() => {
      initResourceButtons(); // Initialize programming language resources
      initResourceSearch(); // Initialize resource search functionality
      // Initialize language resources with W3Schools tutorials and videos
      initLanguageResources();
      // Initialize debug tools
      initDebugTools();

      console.log('UI initialization complete in', Math.round(performance.now() - startTime), 'ms');

      // Hide loading screen immediately after UI is ready
      if (CONFIG.PRIORITY_CONTENT) {
        showLoading(false);
      }
    }, 200);

    // Final priority: Load data from Google Sheets or cache
    setTimeout(() => {
      if (CONFIG.USE_SAMPLE_DATA) {
        console.log("Using sample data instead of Google Sheets");
        const sampleData = initSampleData();
        members = sampleData.members;
        events = sampleData.events;
        hydrateDerived();
        renderAll();
      } else if (CONFIG.SHEET_ID) {
        console.log("Google Sheet ID configured, loading data...");

        // Use optimized data loading if available
        if (typeof loadDataWithFallback === 'function') {
          loadDataWithFallback();
        } else {
          loadData();
        }
      } else {
        console.warn("Google Sheet ID not configured. Please set CONFIG.SHEET_ID to enable Google Sheets integration.");
        const sampleData = initSampleData();
        members = sampleData.members;
        events = sampleData.events;
        hydrateDerived();
        renderAll();
      }
    }, CONFIG.PRIORITY_CONTENT ? 500 : 0);
  }

  // Initialize admin elements with proper protection
  const memberActions = document.querySelector('#members .section-actions');
  const eventActions = document.querySelector('#events .section-actions');

  // Add admin-only class to hide by default until authenticated
  if (memberActions) memberActions.classList.add('admin-only');
  if (eventActions) eventActions.classList.add('admin-only');

  // Initialize Other Clubs modal
  const otherClubsBtn = document.getElementById('otherClubsBtn');
  const clubsModal = document.getElementById('clubMembersModal');
  if (otherClubsBtn && clubsModal) {
    otherClubsBtn.addEventListener('click', () => {
      clubsModal.showModal();
    });

    // Close button for modals
    document.querySelectorAll('.modal-close').forEach(btn => {
      btn.addEventListener('click', () => {
        btn.closest('dialog').close();
      });
    });
  }

  window.addEventListener('scroll', updateActiveNavLink);
  window.addEventListener('resize', onWindowResize);

  // Guarantee loader hides even if fetch or parsing fails
  setTimeout(() => {
    const loader = document.getElementById('loading');
    if (loader) {
      loader.style.opacity = '0';
      setTimeout(() => loader.remove(), 600);
    }
  }, 4000);
});

// Initialize debug tools
function initDebugTools() {
  // Test Google Sheet connection button
  const testButton = document.getElementById('testConnection');
  if (testButton) {
    testButton.addEventListener('click', async () => {
      try {
        testButton.textContent = 'Testing...';
        testButton.disabled = true;

        console.log('Testing Google Sheet connection...');
        const result = await testGoogleSheet();

        console.log('Test completed:', result ? 'Success' : 'Failed');
        testButton.textContent = result ? 'Test Successful' : 'Test Failed';

        setTimeout(() => {
          testButton.textContent = 'Test Sheet Connection';
          testButton.disabled = false;
        }, 3000);
      } catch (error) {
        console.error('Test error:', error);
        displayConnectionStatus(`Test error: ${error.message}`, 'error');
        testButton.textContent = 'Test Failed';

        setTimeout(() => {
          testButton.textContent = 'Test Sheet Connection';
          testButton.disabled = false;
        }, 3000);
      }
    });
  }

  // Toggle debug mode button
  const toggleDebugButton = document.getElementById('toggleDebug');
  if (toggleDebugButton) {
    toggleDebugButton.textContent = CONFIG.DEBUG ? 'Debug: ON' : 'Debug: OFF';

    toggleDebugButton.addEventListener('click', () => {
      CONFIG.DEBUG = !CONFIG.DEBUG;
      toggleDebugButton.textContent = CONFIG.DEBUG ? 'Debug: ON' : 'Debug: OFF';
      displayConnectionStatus(`Debug mode ${CONFIG.DEBUG ? 'enabled' : 'disabled'}`, 'success');
      console.log(`Debug mode ${CONFIG.DEBUG ? 'enabled' : 'disabled'}`);
    });
  }
}

// Minimal safe helpers for active nav link highlighting
function updateActiveNavLink() {
  const links = document.querySelectorAll('.nav-link');
  const scrollY = window.scrollY + 120;
  const sections = ['hero', 'members', 'events', 'programming', 'contact']
    .map(id => document.getElementById(id))
    .filter(Boolean);
  let current = '';
  for (const sec of sections) {
    if (scrollY >= sec.offsetTop && scrollY < sec.offsetTop + sec.offsetHeight) {
      current = sec.id;
      break;
    }
  }
  links.forEach(l => {
    if (l.getAttribute('href') === '#' + current) l.classList.add('active');
    else l.classList.remove('active');
  });
}

function onWindowResize() {
  // Currently nothing required (canvas auto resizes inside initCanvas)
}

// Utility functions

function onWindowResize() {
  // Currently nothing required (canvas auto resizes inside initCanvas)
}

// Guarantee loader hides even if fetch or parsing fails
setTimeout(() => {
  const l = document.getElementById('loading');
  if (l) { l.style.opacity = '0'; setTimeout(() => l.remove(), 600); }
}, 8000);

/* NOTE:
   Deleted legacy unused functions:
   - initializeHeroAnimations
   - initializeScrollEffects
   - initializeStudentsSection / renderStudents / setupStudentFilters
   - initializeCompetitionsSection / renderCompetitions
   - initializeDroneSection / renderDroneMembers
   - initializeGallerySection / renderGallery / setupGalleryFilters
   - initializeBackToTop / initializeAnimations duplicates
   - All associated data arrays (studentsData, competitionsData, etc.)
   These caused ReferenceErrors and blocked execution.
*/

/**
 * Programming Languages Scripts
 */

// Resource data structure
const languageResources = {
  books: {
    c: [],
    cpp: [],
    java: [],
    python: [],
    html: [],
    css: [],
    javascript: [],
    php: [],
    dbms: []
  },
  tutorials: {
    c: [],
    cpp: [],
    java: [],
    python: [],
    html: [],
    css: [],
    javascript: [],
    php: [],
    dbms: []
  }
};

/**
 * Initialize language resources with W3Schools tutorials and video links
 */
function initLanguageResources() {
  // W3Schools tutorials

  // C Programming
  addResource('tutorials', 'c', {
    title: 'W3Schools C Tutorial',
    url: 'https://www.w3schools.com/c/',
    description: 'Comprehensive C programming tutorial with syntax, data types, control structures, functions, arrays, and more.'
  });
  addResource('tutorials', 'c', {
    title: 'C Programming Video Tutorial for Beginners',
    url: 'https://www.youtube.com/watch?v=KJgsSFOSQv0',
    description: 'Full course for beginners covering basic concepts to advanced topics.'
  });

  // C++
  addResource('tutorials', 'cpp', {
    title: 'W3Schools C++ Tutorial',
    url: 'https://www.w3schools.com/cpp/',
    description: 'Learn C++ from basics to advanced topics, including OOP concepts, inheritance, polymorphism, and templates.'
  });
  addResource('tutorials', 'cpp', {
    title: 'C++ Programming Course - Beginner to Advanced',
    url: 'https://www.youtube.com/watch?v=8jLOx1hD3_o',
    description: 'Complete C++ programming guide covering all essential concepts with practical examples.'
  });

  // Java
  addResource('tutorials', 'java', {
    title: 'W3Schools Java Tutorial',
    url: 'https://www.w3schools.com/java/',
    description: 'Comprehensive Java programming tutorial with syntax, methods, classes, files, exceptions, and more.'
  });
  addResource('tutorials', 'java', {
    title: 'Java Programming for Beginners',
    url: 'https://www.youtube.com/watch?v=eIrMbAQSU34',
    description: 'Full Java course covering core concepts, OOP, and practical applications.'
  });

  // Python
  addResource('tutorials', 'python', {
    title: 'W3Schools Python Tutorial',
    url: 'https://www.w3schools.com/python/',
    description: 'Learn Python with tutorials covering Python syntax, data types, functions, file handling, and more.'
  });
  addResource('tutorials', 'python', {
    title: 'Python for Beginners - Full Course',
    url: 'https://www.youtube.com/watch?v=_uQrJ0TkZlc',
    description: 'Comprehensive Python course covering basic to advanced concepts with practical projects.'
  });

  // HTML
  addResource('tutorials', 'html', {
    title: 'W3Schools HTML Tutorial',
    url: 'https://www.w3schools.com/html/',
    description: 'Complete HTML tutorial with examples covering elements, attributes, headings, tables, lists, and more.'
  });
  addResource('tutorials', 'html', {
    title: 'HTML Full Course - Build a Website Tutorial',
    url: 'https://www.youtube.com/watch?v=pQN-pnXPaVg',
    description: 'Learn HTML from scratch with this step-by-step website building tutorial.'
  });

  // CSS
  addResource('tutorials', 'css', {
    title: 'W3Schools CSS Tutorial',
    url: 'https://www.w3schools.com/css/',
    description: 'Learn CSS with tutorials covering selectors, properties, responsive design, animations, and more.'
  });
  addResource('tutorials', 'css', {
    title: 'CSS Tutorial - Zero to Hero',
    url: 'https://www.youtube.com/watch?v=1Rs2ND1ryYc',
    description: 'Complete CSS tutorial from basics to advanced styling techniques and responsive design.'
  });

  // JavaScript
  addResource('tutorials', 'javascript', {
    title: 'W3Schools JavaScript Tutorial',
    url: 'https://www.w3schools.com/js/',
    description: 'Comprehensive JavaScript tutorial covering syntax, DOM manipulation, events, objects, functions, and more.'
  });
  addResource('tutorials', 'javascript', {
    title: 'JavaScript Full Course for Beginners',
    url: 'https://www.youtube.com/watch?v=PkZNo7MFNFg',
    description: 'Learn JavaScript from scratch with practical examples and applications.'
  });

  // PHP
  addResource('tutorials', 'php', {
    title: 'W3Schools PHP Tutorial',
    url: 'https://www.w3schools.com/php/',
    description: 'Learn PHP with tutorials covering syntax, variables, loops, forms, database integration, and more.'
  });
  addResource('tutorials', 'php', {
    title: 'PHP Programming Language Tutorial - Full Course',
    url: 'https://www.youtube.com/watch?v=OK_JCtrrv-c',
    description: 'Comprehensive PHP tutorial covering server-side programming with practical projects.'
  });

  // DBMS
  addResource('tutorials', 'dbms', {
    title: 'W3Schools SQL Tutorial',
    url: 'https://www.w3schools.com/sql/',
    description: 'Complete SQL tutorial with database concepts, queries, joins, and database management.'
  });
  addResource('tutorials', 'dbms', {
    title: 'Database Management System Full Course',
    url: 'https://www.youtube.com/watch?v=eTiP-H9GQ30',
    description: 'Learn DBMS concepts, normalization, SQL, and database design principles.'
  });

  // W3Schools reference books (online reading)

  // C Programming
  addResource('books', 'c', {
    title: 'W3Schools C Reference',
    url: 'https://www.w3schools.com/c/c_reference.php',
    description: 'Complete reference for C language syntax, keywords, and standard library functions.'
  });

  // C++
  addResource('books', 'cpp', {
    title: 'W3Schools C++ Reference',
    url: 'https://www.w3schools.com/cpp/cpp_references.asp',
    description: 'Comprehensive reference for C++ language features, standard library, and common algorithms.'
  });

  // Java
  addResource('books', 'java', {
    title: 'W3Schools Java Reference',
    url: 'https://www.w3schools.com/java/java_ref_keywords.asp',
    description: 'Complete Java reference covering keywords, methods, classes, and Java API documentation.'
  });

  // Python
  addResource('books', 'python', {
    title: 'W3Schools Python Reference',
    url: 'https://www.w3schools.com/python/python_reference.asp',
    description: 'Python language reference with built-in functions, methods, and standard libraries.'
  });

  // HTML
  addResource('books', 'html', {
    title: 'W3Schools HTML Reference',
    url: 'https://www.w3schools.com/tags/default.asp',
    description: 'Complete HTML reference with elements, attributes, global attributes, and event attributes.'
  });

  // CSS
  addResource('books', 'css', {
    title: 'W3Schools CSS Reference',
    url: 'https://www.w3schools.com/cssref/index.php',
    description: 'Comprehensive CSS reference with selectors, properties, functions, and animations.'
  });

  // JavaScript
  addResource('books', 'javascript', {
    title: 'W3Schools JavaScript Reference',
    url: 'https://www.w3schools.com/jsref/default.asp',
    description: 'Complete JavaScript reference with built-in objects, methods, properties, and DOM reference.'
  });

  // PHP
  addResource('books', 'php', {
    title: 'W3Schools PHP Reference',
    url: 'https://www.w3schools.com/php/php_ref_overview.asp',
    description: 'PHP language reference with functions, classes, and extensions.'
  });

  // DBMS
  addResource('books', 'dbms', {
    title: 'W3Schools SQL Reference',
    url: 'https://www.w3schools.com/sql/sql_ref_keywords.asp',
    description: 'SQL reference with syntax, commands, functions, and operators for database management.'
  });
}

/**
 * Initialize resource buttons (books and tutorials)
 */
function initResourceButtons() {
  const resourceModal = document.getElementById('resourceModal');
  const resourceTitle = document.getElementById('resourceTitle');
  const resourceContent = document.getElementById('resourceContent');

  if (!resourceModal || !resourceTitle || !resourceContent) return;

  // Book buttons
  document.querySelectorAll('.books-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const lang = btn.dataset.lang;
      const langName = btn.closest('.lang-card').querySelector('.lang-name').textContent;

      // Set modal title
      resourceTitle.textContent = `${langName} Online Reading Resources`;

      // Set modal content
      if (languageResources.books[lang] && languageResources.books[lang].length > 0) {
        resourceContent.innerHTML = `
          <p class="resource-intro">Access comprehensive W3Schools documentation and references for ${langName}. These resources provide complete coverage of language features, syntax, and best practices to improve your coding skills.</p>
          ${renderResourceList(languageResources.books[lang])}
        `;
      } else {
        resourceContent.innerHTML = '<p class="empty">Online reading resources will be added soon.</p>';
      }

      // Show modal
      resourceModal.showModal();
    });
  });

  // Tutorial buttons
  document.querySelectorAll('.tutorials-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const lang = btn.dataset.lang;
      const langName = btn.closest('.lang-card').querySelector('.lang-name').textContent;

      // Set modal title
      resourceTitle.textContent = `${langName} Tutorials & Videos`;

      // Set modal content
      if (languageResources.tutorials[lang] && languageResources.tutorials[lang].length > 0) {
        let description = '';

        // Customize description based on language
        switch (lang) {
          case 'c':
            description = `Learn ${langName} programming with step-by-step tutorials and video courses. These resources will help you master the fundamentals of C programming, including variables, functions, pointers, and memory management.`;
            break;
          case 'cpp':
            description = `Explore ${langName} with tutorials covering object-oriented programming concepts, templates, STL, and modern C++ features. These resources are perfect for both beginners and those looking to advance their C++ skills.`;
            break;
          case 'java':
            description = `Master ${langName} with tutorials on classes, objects, inheritance, and platform-independent development. These resources cover core Java concepts as well as advanced topics like multithreading and collections.`;
            break;
          case 'python':
            description = `Discover ${langName} through beginner-friendly tutorials and comprehensive video courses. Learn about Python's elegant syntax, data structures, libraries, and its applications in web development, data science, and automation.`;
            break;
          case 'html':
            description = `Start building websites with ${langName} tutorials covering elements, attributes, and semantic markup. These resources will teach you the foundation of web development with hands-on examples and practical projects.`;
            break;
          case 'css':
            description = `Transform your web designs with ${langName} tutorials on styling, layout, animations, and responsive design. Learn how to create beautiful, modern interfaces using CSS frameworks and cutting-edge techniques.`;
            break;
          case 'javascript':
            description = `Unlock the power of ${langName} with tutorials on DOM manipulation, async programming, and modern JS frameworks. These resources will help you build interactive web applications with the latest JavaScript features.`;
            break;
          case 'php':
            description = `Build dynamic websites with ${langName} tutorials covering server-side programming, forms processing, and database integration. Learn how to create secure, scalable web applications with PHP and MySQL.`;
            break;
          case 'dbms':
            description = `Master Database Management Systems with SQL tutorials and relational database concepts. These resources will teach you data modeling, normalization, query optimization, and database administration skills.`;
            break;
          default:
            description = `Learn ${langName} with W3Schools tutorials and video courses. These resources cover everything from basic concepts to advanced techniques.`;
        }

        resourceContent.innerHTML = `
          <p class="resource-intro">${description}</p>
          ${renderResourceList(languageResources.tutorials[lang])}
        `;
      } else {
        resourceContent.innerHTML = '<p class="empty">Tutorial resources will be added soon.</p>';
      }

      // Show modal
      resourceModal.showModal();
    });
  });
}

/**
 * Initialize resource search functionality
 */
function initResourceSearch() {
  const searchInput = document.getElementById('resourceSearch');
  const searchBtn = document.getElementById('resourceSearchBtn');
  const langCards = document.querySelectorAll('.lang-card');

  if (!searchInput || !searchBtn) return;

  // Search function
  const performSearch = () => {
    const searchTerm = searchInput.value.toLowerCase().trim();

    // If search is empty, show all cards
    if (!searchTerm) {
      langCards.forEach(card => {
        card.style.display = '';
      });
      return;
    }

    // Otherwise, filter cards
    langCards.forEach(card => {
      const langName = card.querySelector('.lang-name').textContent.toLowerCase();
      const langDesc = card.querySelector('.small').textContent.toLowerCase();
      const langCategory = card.querySelector('.lang-category').textContent.toLowerCase();

      // Check if any text in the card matches the search term
      if (langName.includes(searchTerm) ||
        langDesc.includes(searchTerm) ||
        langCategory.includes(searchTerm)) {
        card.style.display = '';
      } else {
        card.style.display = 'none';
      }
    });
  };

  // Event listeners
  searchBtn.addEventListener('click', performSearch);

  searchInput.addEventListener('keyup', (e) => {
    if (e.key === 'Enter') {
      performSearch();
    }

    // If search is cleared, show all cards
    if (searchInput.value === '') {
      langCards.forEach(card => {
        card.style.display = '';
      });
    }
  });
}

/**
 * Render a list of resources with enhanced styling and icons
 * @param {Array} resources - The resources to render
 * @returns {string} HTML for the resource list
 */
function renderResourceList(resources) {
  if (!resources || resources.length === 0) {
    return '<p class="empty">No resources available yet.</p>';
  }

  let html = '<ul class="resource-list">';

  resources.forEach(resource => {
    // Determine resource icon based on URL
    let icon = '📚'; // Default icon

    if (resource.url.includes('youtube.com') || resource.url.includes('youtu.be')) {
      icon = '🎬'; // Video icon
    } else if (resource.url.includes('w3schools.com')) {
      icon = '🔍'; // Tutorial/reference icon
    } else if (resource.url.includes('.pdf')) {
      icon = '📄'; // PDF icon
    }

    html += `
      <li class="resource-item">
        <div class="resource-icon">${icon}</div>
        <div class="resource-content">
          <a href="${resource.url}" target="_blank" class="resource-link">
            ${resource.title}
            <span class="resource-external">↗</span>
          </a>
          ${resource.author ? `<span class="resource-author">by ${resource.author}</span>` : ''}
          ${resource.description ? `<p class="resource-desc">${resource.description}</p>` : ''}
        </div>
      </li>
    `;
  });

  html += '</ul>';
  return html;
}

/**
 * Add a new resource (book or tutorial)
 * @param {string} type - Either 'books' or 'tutorials'
 * @param {string} lang - Language identifier (e.g., 'c', 'python')
 * @param {object} resource - Resource object with title, url, author, and description
 */
function addResource(type, lang, resource) {
  if (!languageResources[type] || !languageResources[type][lang]) {
    console.warn(`Invalid resource type or language: ${type}, ${lang}`);
    return;
  }

  languageResources[type][lang].push(resource);
}


// Block unwanted key combinations
document.addEventListener("keydown", function (event) {
  // List of blocked key combos
  if (
    (event.ctrlKey && event.key.toLowerCase() === "c") || // Ctrl+C
    (event.ctrlKey && event.key.toLowerCase() === "s") || // Ctrl+S
    (event.ctrlKey && event.key.toLowerCase() === "u") || // Ctrl+U
    (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "c") || // Ctrl+Shift+C (Inspect)
    (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "i") || // Ctrl+Shift+I (DevTools)
    (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "j") || // Ctrl+Shift+J (Console)
    (event.ctrlKey && event.key.toLowerCase() === "p") || // Ctrl+P (Print)
    (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "s") || // Ctrl+Shift+S (Save As)

    event.key === "F12" // F12 (DevTools)
  ) {
    event.preventDefault();
    alert("This action is disabled on this website 🚫");
  }
});

document.addEventListener("contextmenu", function (event) {
  event.preventDefault();
  alert("Right-click is disabled 🚫");
});
// End of cleaned script