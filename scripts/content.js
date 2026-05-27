console.log("Updating trades");
let runningPnL = 0;

function formatINR(num) {
  const sign = num < 0 ? "-" : "";
  const str = Math.abs(Math.round(num)).toString();
  if (str.length <= 3) return sign + "₹" + str;
  let last3 = str.slice(-3);
  let rest = str.slice(0, -3);
  let formatted = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + last3;
  return sign + "₹" + formatted;
}

function formatDuration(seconds) {
  if (seconds == null) return "-";
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

function formatTime(date) {
  if (!date) return "-";
  const h = String(date.getHours()).padStart(2, "0");
  const m = String(date.getMinutes()).padStart(2, "0");
  const s = String(date.getSeconds()).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

class Trade {
  constructor(buyObj) {
    this.buyTime = buyObj.time;
    this.buyPrice = buyObj.price;
    this.netInvestment = buyObj.price * buyObj.quantity;
    this.pts = 0;
    this.quantity = buyObj.quantity;
    this.initialQuantity = buyObj.quantity;
    this.sellTime = undefined;
    this.isWin = false;
    this.isBreakeven = false;
    this.isClosed = false;
    this.profit = 0;
    this.instrument = buyObj.instrument;
    this.duration = undefined;
    this.sellQuantity = 0;
    this.percentageChange = 0;
  }

  updatePriceAvg(orderObj) {
    this.buyPrice =
      (this.buyPrice * this.quantity + orderObj.price * orderObj.quantity) /
      (this.quantity + orderObj.quantity);
    this.netInvestment += orderObj.price * orderObj.quantity;
    this.quantity += orderObj.quantity;
    this.initialQuantity += orderObj.quantity;
  }

  sellTrade(orderObj) {
    const sellQty = Math.min(orderObj.quantity, this.quantity);
    this.profit += Number(
      (sellQty * orderObj.price - sellQty * this.buyPrice).toFixed(0)
    );
    this.quantity -= sellQty;
    this.sellQuantity += sellQty;
    this.sellTime = orderObj.time;

    if (this.quantity === 0) {
      this.isClosed = true;
      this.isBreakeven = this.profit === 0;
      this.isWin = this.profit > 0;
      this.duration = (this.sellTime.getTime() - this.buyTime.getTime()) / 1000;
      this.pts = Number((this.profit / this.sellQuantity).toFixed(0));
      this.percentageChange = (
        (this.profit * 100) /
        this.netInvestment
      ).toFixed(2);
    }
  }
}

let sleep = (time) => new Promise((res, rej) => setTimeout(() => res(), time));

let globalTableRef = null;
let globalCardRef = null;
let globalToggleRef = null;
let globalOpenRef = null;
let panelsVisible = true;

setTimeout(async () => {
  let showAllBtn = document.querySelector("table td.show-all-col > a");
  if (showAllBtn !== null) {
    showAllBtn.click();
    await sleep(1000);
  }
  let tableEl = document.querySelector("table");
  if (tableEl == null) {
    tradeOverview([]);
    return;
  }
  let allOrdersEl = tableEl.querySelectorAll("tr");
  let allOrders = [];
  for (let i = 0; i < allOrdersEl.length; i++) {
    let order = getOrderData(allOrdersEl[i]);
    if (order) allOrders.push(order);
  }
  allOrders = allOrders.filter((order) => order.status === "COMPLETE");
  // Timestamps are only second-resolution, so same-second orders tie. Break
  // ties by processing BUY before SELL to avoid orphaning a same-second sell
  // (which would drop its P&L and leave the buy as a phantom open trade).
  allOrders.sort((a, b) => {
    if (a.time - b.time !== 0) return a.time - b.time;
    if (a.type === b.type) return 0;
    return a.type === "BUY" ? -1 : 1;
  });

  const allTrades = [];
  let ignoredOrders = 0;
  for (const order of allOrders) {
    const existingTrade = allTrades.find(
      (trade) => trade.instrument === order.instrument && !trade.isClosed
    );
    if (order.type === "BUY" && existingTrade === undefined) {
      const trade = new Trade(order);
      allTrades.push(trade);
    } else if (order.type === "BUY") {
      existingTrade.updatePriceAvg(order);
    } else if (existingTrade !== undefined) {
      existingTrade.sellTrade(order);
    } else {
      ignoredOrders++;
      console.log("Ignored order (no matching buy):", order);
    }
  }
  if (ignoredOrders > 0) {
    console.warn(`Drishyam: ${ignoredOrders} order(s) ignored (short sells or unmatched orders)`);
  }

  tradeOverview(allTrades, ignoredOrders);
}, 1200);

function getOrderData(rowEl) {
  if (rowEl.classList.contains("show-all-row")) {
    return;
  }
  const quantityEl = rowEl.querySelector(".quantity");
  const priceEl = rowEl.querySelector(".average-price");
  const typeEl = rowEl.querySelector(".transaction-type");
  const statusEl = rowEl.querySelector(".order-status");
  const instrumentEl = rowEl.querySelector(".instrument");
  if (!quantityEl || !priceEl || !typeEl || !statusEl || !instrumentEl) {
    return;
  }
  let quantity = quantityEl.innerText;
  quantity = Number(quantity.split("/")[0].trim());

  let priceSpan = priceEl.querySelector("span");
  let priceText = "";
  if (priceSpan) {
    // Get only direct text nodes, ignoring child elements like trigger price div
    for (const node of priceSpan.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        priceText += node.textContent;
      }
    }
  } else {
    priceText = priceEl.innerText;
  }
  let price = priceText.trim();
  if (price.includes("/")) {
    price = price.split("/")[0].trim();
  }
  price = price.replace(/,/g, "");

  price = Number(price);
  let timeArr = rowEl.querySelector(".order-timestamp")
    ? rowEl.querySelector(".order-timestamp").innerText.split(":")
    : [0, 0, 0];

  let time = new Date();
  time.setHours(timeArr[0]);
  time.setMinutes(timeArr[1]);
  time.setSeconds(timeArr[2]);
  const type = typeEl.innerText;
  const status = statusEl.innerText;
  let instrument = instrumentEl.innerText;
  instrument = instrument.replace(/ NFO /gi, "");
  instrument = instrument.replace(/ w /g, "");
  return { quantity, price, time, type, status, instrument };
}

function createToggleButton() {
  let btn = document.createElement("button");
  btn.classList.add("drishyam-toggle");
  btn.innerText = "Hide Drishyam";
  btn.addEventListener("click", () => {
    panelsVisible = !panelsVisible;
    if (globalTableRef) globalTableRef.style.display = panelsVisible ? "" : "none";
    if (globalCardRef) globalCardRef.style.display = panelsVisible ? "" : "none";
    if (globalOpenRef) globalOpenRef.style.display = panelsVisible ? "" : "none";
    btn.innerText = panelsVisible ? "Hide Drishyam" : "Show Drishyam";
  });
  globalToggleRef = btn;
  document.body.appendChild(btn);
}

function createTradeTable(closedTrades, sortKey = null, sortAsc = true) {
  if (globalTableRef) globalTableRef.remove();

  let trades = [...closedTrades];
  if (sortKey) {
    trades.sort((a, b) => {
      let valA = a[sortKey];
      let valB = b[sortKey];
      if (typeof valA === "string") return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      return sortAsc ? valA - valB : valB - valA;
    });
  }

  let tableContainer = document.createElement("div");
  globalTableRef = tableContainer;
  tableContainer.classList.add("summary-container");

  let newTable = document.createElement("table");
  newTable.classList.add("summary");
  let tableHeading = document.createElement("thead");
  tableHeading.innerHTML = createHeading(sortKey, sortAsc);
  newTable.appendChild(tableHeading);

  // Add sort click handlers
  const headers = tableHeading.querySelectorAll("th[data-sort]");
  headers.forEach((th) => {
    th.addEventListener("click", () => {
      const key = th.getAttribute("data-sort");
      const newAsc = key === sortKey ? !sortAsc : true;
      createTradeTable(closedTrades, key, newAsc);
    });
  });

  let tableBody = document.createElement("tbody");
  runningPnL = 0;
  let maxDrawdown = 0;
  let peakPnL = 0;

  for (let i = 0; i < trades.length; i++) {
    const trade = trades[i];
    runningPnL += trade.profit;
    if (runningPnL > peakPnL) peakPnL = runningPnL;
    const drawdown = peakPnL - runningPnL;
    if (drawdown > maxDrawdown) maxDrawdown = drawdown;
    tableBody.innerHTML += createRow(trade, runningPnL);
  }
  newTable.appendChild(tableBody);
  tableContainer.appendChild(newTable);

  // Max drawdown footer
  if (trades.length > 0) {
    let footer = document.createElement("div");
    footer.classList.add("drawdown-footer");
    footer.innerHTML = `Max Drawdown: ${formatINR(maxDrawdown)}`;
    tableContainer.appendChild(footer);
  }

  document.body.appendChild(tableContainer);
}

function createTradeSummary(winTrades, loseTrades, openTrades, ignoredOrders = 0) {
  if (globalCardRef) globalCardRef.remove();

  let card = document.createElement("div");
  card.classList.add("summary-card");
  globalCardRef = card;

  const totalClosed = winTrades.length + loseTrades.length;

  if (totalClosed === 0 && openTrades.length === 0) {
    card.innerHTML += `<h2>No trades yet.</h2>`;
  } else if (totalClosed > 0) {
    const winAmount = Number(
      winTrades.reduce((a, b) => a + b.profit, 0).toFixed(2)
    );
    const loseAmount = Number(
      loseTrades.reduce((a, b) => a + b.profit, 0).toFixed(2)
    );
    let netPoints =
      winTrades.reduce((a, b) => a + b.pts, 0) +
      loseTrades.reduce((a, b) => a + b.pts, 0);
    const winRate = ((winTrades.length / totalClosed) * 100).toFixed(1);

    card.innerHTML += `<h2>TRADE SUMMARY</h2>`;
    card.innerHTML += `<p class="win-rate">Win Rate: ${winRate}% (${winTrades.length}/${totalClosed})</p>`;
    card.innerHTML += `<hr>`;
    card.innerHTML += `<h2 class="subheading">Winning Trades</h2>`;
    card.innerHTML += `<p>Trades: ${winTrades.length}, Net Profit: ${formatINR(winAmount)}</p>`;
    if (winTrades.length > 0) {
      card.innerHTML += `<p class="success">${formatINR(winAmount / winTrades.length)} profit per trade</p>`;
    }
    card.innerHTML += `<hr>`;
    card.innerHTML += `<h2 class="subheading">Losing Trades</h2>`;
    card.innerHTML += `<p>Trades: ${loseTrades.length}, Net Loss: ${formatINR(loseAmount)}</p>`;
    if (loseTrades.length > 0) {
      card.innerHTML += `<p class="danger">${formatINR(loseAmount / loseTrades.length)} loss per trade</p>`;
    }
    card.innerHTML += `<hr>`;
    card.innerHTML += `<h2>Total: ${formatINR(winAmount + loseAmount)} (${totalClosed} trades)</h2>`;
    card.innerHTML += `<h2>Net Points: ${netPoints}</h2>`;
  }

  if (ignoredOrders > 0) {
    card.innerHTML += `<p class="ignored-warning">⚠ ${ignoredOrders} order(s) unmatched (short sells or unmatched orders) — P&L may be incomplete</p>`;
  }

  document.body.appendChild(card);
}

function createOpenTradesSection(openTrades) {
  if (globalOpenRef) globalOpenRef.remove();
  if (openTrades.length === 0) return;

  let container = document.createElement("div");
  container.classList.add("open-trades-container");
  globalOpenRef = container;

  let heading = document.createElement("h3");
  heading.innerText = `Open Positions (${openTrades.length})`;
  container.appendChild(heading);

  let table = document.createElement("table");
  table.classList.add("summary", "open-trades-table");
  table.innerHTML = `
    <thead>
      <tr>
        <th>Instrument</th>
        <th>Qty</th>
        <th>Avg Buy</th>
        <th>Unrealized P&L</th>
        <th>Since</th>
      </tr>
    </thead>
  `;
  let tbody = document.createElement("tbody");
  for (const trade of openTrades) {
    const unrealized = trade.profit;
    const rowClass = unrealized > 0 ? "win" : unrealized < 0 ? "loss" : "breakeven";
    tbody.innerHTML += `
      <tr class="${rowClass}">
        <td>${trade.instrument}</td>
        <td>${trade.quantity}</td>
        <td>${formatINR(trade.buyPrice)}</td>
        <td>${formatINR(unrealized)}</td>
        <td>${formatTime(trade.buyTime)}</td>
      </tr>
    `;
  }
  table.appendChild(tbody);
  container.appendChild(table);
  document.body.appendChild(container);
}

function tradeOverview(allTrades = [], ignoredOrders = 0) {
  if (allTrades.length === 0) {
    createTradeSummary([], [], [], ignoredOrders);
    createToggleButton();
    return;
  }
  runningPnL = 0;
  let winTrades = [];
  let loseTrades = [];
  let openTrades = [];
  for (const trade of allTrades) {
    if (trade.isClosed && trade.isBreakeven) {
      winTrades.push(trade); // breakeven grouped with wins for counting
    } else if (trade.isWin && trade.isClosed) {
      winTrades.push(trade);
    } else if (trade.isClosed && !trade.isWin) {
      loseTrades.push(trade);
    } else {
      openTrades.push(trade);
    }
  }
  const closedTrades = allTrades.filter((trade) => trade.isClosed);
  createTradeTable(closedTrades);
  createTradeSummary(winTrades, loseTrades, openTrades, ignoredOrders);
  createOpenTradesSection(openTrades);
  createToggleButton();
}

function createRow(trade, currentPnL) {
  const rowClass = trade.isBreakeven ? "breakeven" : trade.isWin ? "win" : "loss";
  return `
        <tr class="${rowClass}">
            <td>${trade.instrument}</td>
            <td>${formatINR(trade.profit)}</td>
            <td>${trade.pts}</td>
            <td>${trade.percentageChange}%</td>
            <td>${formatINR(currentPnL)}</td>
            <td>${formatDuration(trade.duration)}</td>
            <td class="time-cell">${formatTime(trade.buyTime)} - ${formatTime(trade.sellTime)}</td>
        </tr>
    `;
}

function createHeading(sortKey, sortAsc) {
  const arrow = (key) => {
    if (key !== sortKey) return " ↕";
    return sortAsc ? " ↑" : " ↓";
  };
  return `
        <tr>
            <th scope="col" data-sort="instrument" class="sortable">Instrument${arrow("instrument")}</th>
            <th scope="col" data-sort="profit" class="sortable">Profit${arrow("profit")}</th>
            <th scope="col" data-sort="pts" class="sortable">Points${arrow("pts")}</th>
            <th scope="col" data-sort="percentageChange" class="sortable">%${arrow("percentageChange")}</th>
            <th scope="col">PnL</th>
            <th scope="col" data-sort="duration" class="sortable">Duration${arrow("duration")}</th>
            <th scope="col">Time</th>
        </tr>
    `;
}
