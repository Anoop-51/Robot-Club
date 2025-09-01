/**
 * Debug tools for testing Google Sheet connection
 */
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