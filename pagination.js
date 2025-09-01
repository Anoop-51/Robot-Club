/**
 * Pagination Manager
 * 
 * Handles efficient pagination for large datasets without loading all records at once.
 * Features:
 * - Dynamically calculates total pages
 * - Manages current page state
 * - Provides page navigation controls
 * - Supports variable items per page
 * - Optionally scrolls to top when changing pages
 */
class PaginationManager {
  /**
   * Create a new pagination manager
   * @param {Object} config - Configuration options
   * @param {number} config.pageSize - Number of items per page
   * @param {boolean} config.scrollToTopOnPageChange - Whether to scroll to top when changing pages
   * @param {Element} config.containerElement - The container element to scroll to
   */
  constructor(config = {}) {
    this.config = {
      pageSize: config.pageSize || 20,
      scrollToTopOnPageChange: config.scrollToTopOnPageChange !== false,
      containerElement: config.containerElement || document.body
    };
    
    this.currentPage = 1;
    this.totalItems = 0;
    this.totalPages = 0;
    this.items = [];
    this.renderCallback = null;
    this.renderContainer = null;
  }
  
  /**
   * Initialize the pagination with data and render callback
   * @param {Array} items - The full dataset
   * @param {Function} renderCallback - Function to render a page of items
   * @param {Element} container - Element to render pagination controls in
   */
  init(items, renderCallback, container) {
    this.items = items;
    this.totalItems = items.length;
    this.totalPages = Math.ceil(this.totalItems / this.config.pageSize);
    this.renderCallback = renderCallback;
    this.renderContainer = container;
    
    this.render();
  }
  
  /**
   * Update the dataset and re-render
   * @param {Array} items - The updated dataset
   */
  update(items) {
    this.items = items;
    this.totalItems = items.length;
    this.totalPages = Math.ceil(this.totalItems / this.config.pageSize);
    
    // Ensure current page is valid
    if (this.currentPage > this.totalPages) {
      this.currentPage = Math.max(1, this.totalPages);
    }
    
    this.render();
  }
  
  /**
   * Render the current page and pagination controls
   */
  render() {
    // Ensure we have all required elements
    if (!this.renderCallback || !this.renderContainer) return;
    
    // Calculate the items to display for current page
    const startIndex = (this.currentPage - 1) * this.config.pageSize;
    const endIndex = Math.min(startIndex + this.config.pageSize, this.totalItems);
    const itemsToRender = this.items.slice(startIndex, endIndex);
    
    // Render the items
    this.renderCallback(itemsToRender);
    
    // Render pagination controls
    this.renderPagination();
  }
  
  /**
   * Render pagination controls
   */
  renderPagination() {
    if (!this.renderContainer) return;
    
    if (this.totalPages <= 1) {
      this.renderContainer.innerHTML = '';
      return;
    }
    
    const pagination = document.createElement('div');
    pagination.className = 'pagination';
    
    // Previous button
    const prevBtn = document.createElement('button');
    prevBtn.className = 'page-btn prev-btn';
    prevBtn.textContent = '←';
    prevBtn.disabled = this.currentPage === 1;
    prevBtn.addEventListener('click', () => this.goToPage(this.currentPage - 1));
    pagination.appendChild(prevBtn);
    
    // Page buttons
    const maxVisiblePages = 5;
    const halfVisible = Math.floor(maxVisiblePages / 2);
    
    let startPage = Math.max(1, this.currentPage - halfVisible);
    let endPage = Math.min(this.totalPages, startPage + maxVisiblePages - 1);
    
    if (endPage - startPage + 1 < maxVisiblePages) {
      startPage = Math.max(1, endPage - maxVisiblePages + 1);
    }
    
    // First page
    if (startPage > 1) {
      const firstBtn = document.createElement('button');
      firstBtn.className = 'page-btn';
      firstBtn.textContent = '1';
      firstBtn.addEventListener('click', () => this.goToPage(1));
      pagination.appendChild(firstBtn);
      
      if (startPage > 2) {
        const ellipsis = document.createElement('span');
        ellipsis.className = 'page-ellipsis';
        ellipsis.textContent = '…';
        pagination.appendChild(ellipsis);
      }
    }
    
    // Page numbers
    for (let i = startPage; i <= endPage; i++) {
      const pageBtn = document.createElement('button');
      pageBtn.className = `page-btn ${i === this.currentPage ? 'active' : ''}`;
      pageBtn.textContent = i;
      pageBtn.addEventListener('click', () => this.goToPage(i));
      pagination.appendChild(pageBtn);
    }
    
    // Last page
    if (endPage < this.totalPages) {
      if (endPage < this.totalPages - 1) {
        const ellipsis = document.createElement('span');
        ellipsis.className = 'page-ellipsis';
        ellipsis.textContent = '…';
        pagination.appendChild(ellipsis);
      }
      
      const lastBtn = document.createElement('button');
      lastBtn.className = 'page-btn';
      lastBtn.textContent = this.totalPages;
      lastBtn.addEventListener('click', () => this.goToPage(this.totalPages));
      pagination.appendChild(lastBtn);
    }
    
    // Next button
    const nextBtn = document.createElement('button');
    nextBtn.className = 'page-btn next-btn';
    nextBtn.textContent = '→';
    nextBtn.disabled = this.currentPage === this.totalPages;
    nextBtn.addEventListener('click', () => this.goToPage(this.currentPage + 1));
    pagination.appendChild(nextBtn);
    
    // Page info
    const pageInfo = document.createElement('span');
    pageInfo.className = 'page-info';
    pageInfo.textContent = `${startIndex + 1}-${endIndex} of ${this.totalItems}`;
    pagination.appendChild(pageInfo);
    
    // Replace the container contents with the new pagination
    this.renderContainer.innerHTML = '';
    this.renderContainer.appendChild(pagination);
  }
  
  /**
   * Navigate to a specific page
   * @param {number} page - The page number to go to
   */
  goToPage(page) {
    if (page < 1 || page > this.totalPages) return;
    
    this.currentPage = page;
    
    // Scroll to top if configured
    if (this.config.scrollToTopOnPageChange) {
      this.config.containerElement.scrollIntoView({ behavior: 'smooth' });
    }
    
    this.render();
  }
  
  /**
   * Get the range of items currently displayed
   * @returns {Object} Object with startIndex, endIndex, and totalItems
   */
  get displayRange() {
    const startIndex = (this.currentPage - 1) * this.config.pageSize;
    const endIndex = Math.min(startIndex + this.config.pageSize, this.totalItems);
    
    return {
      startIndex,
      endIndex,
      totalItems: this.totalItems
    };
  }
}

// Make the pagination manager available globally
window.PaginationManager = PaginationManager;