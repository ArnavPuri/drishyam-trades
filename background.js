
/* When the browser-action button is clicked, request trade data from content script */
chrome.action.onClicked.addListener(function (tab) {
  chrome.tabs.sendMessage(tab.id, { text: "report_back" }, function (response) {
    if (response) {
      console.log("Trade data received:", response);
    }
  });
});
