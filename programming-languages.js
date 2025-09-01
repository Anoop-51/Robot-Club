/**
 * Programming Languages Page Scripts
 * Handles resource modals, buttons, and other interactions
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
 * Initialize the programming languages page
 */
function initProgrammingPage() {
  // Initialize resource buttons
  initResourceButtons();
  
  // Initialize theme toggle
  initTheme();
  
  // Initialize navigation
  initNav();
  
  // Initialize back-to-top button
  initBackTop();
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
      resourceTitle.textContent = `${langName} Books`;
      
      // Set modal content
      if (languageResources.books[lang] && languageResources.books[lang].length > 0) {
        resourceContent.innerHTML = renderResourceList(languageResources.books[lang]);
      } else {
        resourceContent.innerHTML = '<p class="empty">Book resources will be added soon.</p>';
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
      resourceTitle.textContent = `${langName} Tutorials`;
      
      // Set modal content
      if (languageResources.tutorials[lang] && languageResources.tutorials[lang].length > 0) {
        resourceContent.innerHTML = renderResourceList(languageResources.tutorials[lang]);
      } else {
        resourceContent.innerHTML = '<p class="empty">Tutorial resources will be added soon.</p>';
      }
      
      // Show modal
      resourceModal.showModal();
    });
  });
  
  // Close modal buttons
  document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', () => {
      btn.closest('dialog').close();
    });
  });
}

/**
 * Render a list of resources
 * @param {Array} resources - The resources to render
 * @returns {string} HTML for the resource list
 */
function renderResourceList(resources) {
  if (!resources || resources.length === 0) {
    return '<p class="empty">No resources available yet.</p>';
  }
  
  let html = '<ul class="resource-list">';
  
  resources.forEach(resource => {
    html += `
      <li class="resource-item">
        <a href="${resource.url}" target="_blank" class="resource-link">
          ${resource.title}
        </a>
        ${resource.author ? `<span class="resource-author">by ${resource.author}</span>` : ''}
        ${resource.description ? `<p class="resource-desc">${resource.description}</p>` : ''}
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

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  initProgrammingPage();
  
  // Set current year in footer
  document.getElementById('year').textContent = new Date().getFullYear();
});