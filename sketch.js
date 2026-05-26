let myMap;
let canvas;
let mappa;

// 地圖設定：中心點為台北市，縮放層級 12
const options = {
  lat: 25.0478,
  lng: 121.5319,
  zoom: 12,
  style: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
};

// 台北市主要測站經緯度座標對照表 (用於地圖定位)
const stationCoords = {
  "湖田國小": { lat: 25.1528, lon: 121.5323 },
  "大屯國小": { lat: 25.1741, lon: 121.4925 },
  "桃源國中": { lat: 25.1397, lon: 121.4914 },
  "北投國小": { lat: 25.1321, lon: 121.5005 },
  "陽明高中": { lat: 25.0945, lon: 121.5148 },
  "太平國小": { lat: 25.0610, lon: 121.5111 },
  "民生國中": { lat: 25.0602, lon: 121.5606 },
  "中正國中": { lat: 25.0336, lon: 121.5201 },
  "三興國小": { lat: 25.0303, lon: 121.5583 },
  "格致國中": { lat: 25.1362, lon: 121.5387 },
  "平等國小": { lat: 25.1278, lon: 121.5714 },
  "至善國中": { lat: 25.1014, lon: 121.5489 },
  "碧湖國小": { lat: 25.0811, lon: 121.5878 },
  "東湖國小": { lat: 25.0689, lon: 121.6169 },
  "瑠公國中": { lat: 25.0372, lon: 121.5847 },
  "舊莊國小": { lat: 25.0402, lon: 121.6186 },
  "博嘉國小": { lat: 25.0000, lon: 121.5886 },
  "北政國中": { lat: 24.9861, lon: 121.5786 },
  "長安國小": { lat: 25.0489, lon: 121.5283 },
  "萬華國中": { lat: 25.0278, lon: 121.4986 },
  "台灣大學(新)": { lat: 25.0175, lon: 121.5397 },
  "雙園": { lat: 25.0232, lon: 121.4925 },
  "中洲": { lat: 25.1235, lon: 121.4608 }
};

let rainData = [];
let lastUpdated = "";
let sidebarHoveredStation = null;

// 使用氣象署 API (O-A0002-001)
// 在 apiUrl 後方加入 CountyName 參數，讓伺服器端直接過濾台北市資料，大幅減少下載大小
const apiUrl = 'https://opendata.cwa.gov.tw/api/v1/rest/datastore/O-A0002-001?Authorization=rdec-key-123-45678-011121314&parameterName=' + encodeURIComponent('縣市') + '&parameterValue=' + encodeURIComponent('臺北市');
// 使用公共的 CORS 代理伺服器 (CORS Proxy)
const proxyUrl = 'https://api.allorigins.win/raw?url='; // 更換一個有時較穩定的代理

function setup() {
  // 建立全螢幕畫布
  canvas = createCanvas(windowWidth, windowHeight);
  
  // 建立地圖並將畫布疊加其上
  mappa = new Mappa('Leaflet');
  myMap = mappa.tileMap(options);
  myMap.overlay(canvas);
  
  // 初始取得資料
  fetchRainData();
  
  // 設定每 5 分鐘自動更新一次 (300,000 毫秒)
  setInterval(fetchRainData, 300000);
}

function fetchRainData() {
  // 結合代理伺服器與目標 API 網址
  const fullUrl = proxyUrl + encodeURIComponent(apiUrl);
  
  loadJSON(fullUrl, (data) => {
    // 解析氣象署資料結構
    if (data && data.records && data.records.Station) {
      // 嚴格依照 CountyName 過濾臺北市的測站，兼容兩種「台」的寫法
      rainData = data.records.Station.filter(s => 
        s.GeoAddr && (s.GeoAddr.CountyName === "臺北市" || s.GeoAddr.CountyName === "台北市")
      );
      lastUpdated = new Date().toLocaleTimeString();
      console.log("資料已更新:", lastUpdated);
    }
  }, (error) => {
    console.error("無法取得資料:", error);
  });
}

function draw() {
  // 清除畫布（透明），以便看見下層的地圖
  clear();

  let mapHoveredStation = null;
  sidebarHoveredStation = null; // 每幀重置

  // --- 1. 繪製地圖上的圓點 ---
  for (let i = 0; i < rainData.length; i++) {
    let station = rainData[i];
    let name = station.StationName;
    let rainVal = parseFloat(station.RainfallElement.Now.Precipitation);

    let coords = stationCoords[name.trim()];
    let lat = coords ? coords.lat : parseFloat(station.Latitude);
    let lon = coords ? coords.lon : parseFloat(station.Longitude);

    if (!isNaN(lat) && !isNaN(lon)) {
      let pos = myMap.latLngToPixel(lat, lon);
      let isSelected = (name === sidebarHoveredStation);

      push();
      let d = 10;
      
      // 顏色邏輯：大於10mm紅色，其餘白色
      if (rainVal > 10) {
        fill(255, 0, 0, 200);
      } else {
        fill(255, 255, 255, 200);
      }

      // 偵測滑鼠是否在圓點上
      if (dist(mouseX, mouseY, pos.x, pos.y) < d || name === sidebarHoveredStation) { 
        mapHoveredStation = station;
        fill(255, 255, 0); // 選中或懸停時變黃色
        d = 18; 
      }
      
      stroke(0, 100);
      strokeWeight(1);
      noStroke();
      ellipse(pos.x, pos.y, d, d);
      pop();
    }
  }

  // --- 2. 繪製左側面板 (Sidebar) ---
  drawSidebar();

  // --- 3. 繪製右上角天氣效果 ---
  drawWeatherEffect();

  // --- 4. 繪製中間上方日期時間 ---
  drawDateTime();

  // --- 5. 繪製 Tooltip ---
  if (mapHoveredStation) {
    drawTooltip(mouseX, mouseY, mapHoveredStation);
  }
}

function drawSidebar() {
  push();
  // 面板背景
  fill(0, 0, 0, 150);
  noStroke();
  rect(0, 0, 220, height);

  // 標題與更新時間
  fill(255);
  textSize(18);
  text("台北市測站列表", 20, 40);
  textSize(11);
  fill(200);
  text("更新: " + (lastUpdated || "讀取中"), 20, 60);

  // 繪製列表
  let startY = 90;
  let itemHeight = 22;
  
  // 只顯示有數值的測站，避免列表過長
  let displayList = rainData.filter(s => parseFloat(s.RainfallElement.Now.Precipitation) >= 0);

  textSize(12);
  for (let i = 0; i < displayList.length; i++) {
    let s = displayList[i];
    let y = startY + i * itemHeight;
    let rainVal = parseFloat(s.RainfallElement.Now.Precipitation);

    // 偵測滑鼠是否懸停在文字上
    if (mouseX > 10 && mouseX < 200 && mouseY > y - 15 && mouseY < y + 5) {
      sidebarHoveredStation = s.StationName;
      fill(255, 255, 0);
    } else {
      fill(rainVal > 10 ? [255, 100, 100] : 255);
    }

    let rainText = (rainVal < 0) ? "無" : rainVal.toFixed(1);
    text(`${s.StationName}: ${rainText} mm`, 20, y);
  }

  // --- 5. 圖例面板 (Legend) ---
  let legendY = height - 80;
  fill(255);
  text("圖例說明：", 20, legendY);
  
  fill(150, 0, 0);
  ellipse(30, legendY + 20, 10, 10);
  fill(255);
  text("> 10mm (大雨)", 45, legendY + 25);
  
  fill(255, 50, 50);
  ellipse(30, legendY + 45, 10, 10);
  fill(255);
  text("<= 10mm (普通)", 45, legendY + 50);
  
  pop();
}

function drawWeatherEffect() {
  push();
  translate(width - 80, 80);
  
  // 計算平均雨量來決定天氣
  let totalRain = 0;
  rainData.forEach(s => {
    let r = parseFloat(s.RainfallElement.Now.Precipitation);
    if (r > 0) totalRain += r;
  });

  if (totalRain > 0) {
    // 下雨效果
    stroke(0, 150, 255);
    strokeWeight(2);
    for (let i = 0; i < 5; i++) {
      let xOff = sin(frameCount * 0.1 + i) * 10;
      line(-20 + i*10 + xOff, -20 + (frameCount % 20), -20 + i*10 + xOff, 0 + (frameCount % 20));
    }
    noStroke();
    fill(150); // 雲
    ellipse(-10, -20, 40, 30);
    ellipse(10, -20, 50, 35);
  } else {
    // 大太陽效果
    fill(255, 200, 0);
    noStroke();
    ellipse(0, 0, 50, 50);
    stroke(255, 200, 0);
    strokeWeight(3);
    for (let a = 0; a < TWO_PI; a += PI / 4) {
      let x1 = cos(a + frameCount * 0.02) * 30;
      let y1 = sin(a + frameCount * 0.02) * 30;
      let x2 = cos(a + frameCount * 0.02) * 45;
      let y2 = sin(a + frameCount * 0.02) * 45;
      line(x1, y1, x2, y2);
    }
  }
  pop();
}

function drawDateTime() {
  push();
  let now = new Date();
  let dateStr = now.toLocaleDateString();
  let timeStr = now.toLocaleTimeString();
  let fullStr = `${dateStr} ${timeStr}`;

  textAlign(CENTER, TOP);
  textSize(18);
  fill(0, 0, 0, 120); // 半透明背景以增強文字可讀性
  noStroke();
  let w = textWidth(fullStr) + 40;
  // 在中間上方繪製圓角矩形框
  rect(width / 2 - w / 2, 15, w, 35, 10);

  fill(255); // 白色文字
  text(fullStr, width / 2, 22);
  pop();
}

function drawTooltip(x, y, s) {
  let rain = s.RainfallElement.Now.Precipitation;
  // 處理氣象署常見的無效值 -999.0
  let rainText = (rain < 0) ? "無資料" : rain + " mm";
  
  let info = `測站: ${s.StationName}\n雨量: ${rainText}\n行政區: ${s.GeoAddr.TownName}`;
  
  fill(255, 255, 255, 230);
  stroke(200, 0, 0);
  rect(x + 15, y - 70, 160, 75, 8);
  
  noStroke();
  fill(0);
  textSize(13);
  textAlign(LEFT, TOP);
  text(info, x + 25, y - 53);
}

function windowResized() {
  // 當視窗大小改變時，重新調整畫布大小
  resizeCanvas(windowWidth, windowHeight);
}