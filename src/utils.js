// ASCII Rendering Utilities for IKI Terminal

// 1. Render ASCII Table
export function renderAsciiTable(headers, rows) {
  if (!rows || rows.length === 0) {
    return 'No data available.';
  }

  // Calculate column widths
  const colWidths = headers.map((header, index) => {
    let max = header.length;
    rows.forEach(row => {
      const val = row[index] !== undefined ? String(row[index]) : '';
      if (val.length > max) max = val.length;
    });
    return max;
  });

  // Create separator line
  const makeSeparator = () => {
    return '+' + colWidths.map(w => '-'.repeat(w + 2)).join('+') + '+';
  };

  const separator = makeSeparator();

  // Header line
  const headerLine = '|' + headers.map((h, i) => ' ' + h.padEnd(colWidths[i]) + ' ').join('|') + '|';

  // Row lines
  const rowLines = rows.map(row => {
    return '|' + row.map((val, i) => {
      const strVal = val !== undefined ? String(val) : '';
      return ' ' + strVal.padEnd(colWidths[i]) + ' ';
    }).join('|') + '|';
  });

  return [separator, headerLine, separator, ...rowLines, separator].join('\n');
}

// 2. Render ASCII Calendar
export function renderAsciiCalendar(year, month, eventDates = []) {
  // eventDates is an array of day numbers (integers)
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  
  const header = `    ${monthNames[month]} ${year}`;
  const daysHeader = ' Su Mo Tu We Th Fr Sa';
  
  const firstDay = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();
  
  const lines = [header, daysHeader];
  let currentLine = '';
  
  // Fill initial blanks
  for (let i = 0; i < firstDay; i++) {
    currentLine += '   ';
  }
  
  for (let day = 1; day <= totalDays; day++) {
    const isEvent = eventDates.includes(day);
    const dayStr = String(day).padStart(2);
    const cell = isEvent ? `${dayStr}*` : ` ${dayStr}`;
    
    currentLine += cell;
    
    if ((day + firstDay) % 7 === 0 || day === totalDays) {
      lines.push(currentLine);
      currentLine = '';
    }
  }
  
  return lines.join('\n');
}

// 3. Render VFS Directory Tree
export function renderAsciiTree(vfs, startPath = '/') {
  const result = [];
  
  function walk(path, prefix = '') {
    const node = vfs[path];
    if (!node) return;
    
    const parts = path.split('/');
    const name = parts[parts.length - 1] || '/';
    
    result.push(prefix + (prefix ? '└── ' : '') + name);
    
    if (node.type === 'dir' && node.children) {
      const nextPrefix = prefix + (prefix ? '    ' : '');
      node.children.forEach(childName => {
        const childPath = path === '/' ? `/${childName}` : `${path}/${childName}`;
        walk(childPath, nextPrefix);
      });
    }
  }
  
  walk(startPath);
  return result.join('\n');
}

// 4. Generate Ascii QR Code (simulated QR grid based on input text hash)
export function generateAsciiQrCode(text) {
  // Simple hash function to seed the random QR generator
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = text.charCodeAt(i) + ((hash << 5) - hash);
  }
  
  // 17x17 grid (mini QR code)
  const size = 17;
  const grid = Array(size).fill(0).map(() => Array(size).fill(0));
  
  // Seedable pseudo-random helper
  let seed = Math.abs(hash) || 987654321;
  function randomBit() {
    const x = Math.sin(seed++) * 10000;
    return (x - Math.floor(x)) > 0.5 ? 1 : 0;
  }
  
  // Fill borders and corners with QR patterns (Position Detection Patterns)
  // Corners at (0,0), (0, 12), (12, 0)
  const corners = [[0, 0], [0, 12], [12, 0]];
  
  for (const [cy, cx] of corners) {
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        // Outline block of 5x5
        if (y === 0 || y === 4 || x === 0 || x === 4 || (y === 2 && x === 2)) {
          grid[cy + y][cx + x] = 1;
        } else {
          grid[cy + y][cx + x] = 0;
        }
      }
    }
  }
  
  // Fill the rest randomly based on hash seed
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Don't overwrite corners
      const inCorner = corners.some(([cy, cx]) => {
        return y >= cy && y < cy + 5 && x >= cx && x < cx + 5;
      });
      if (!inCorner) {
        grid[y][x] = randomBit();
      }
    }
  }
  
  // Convert grid to ASCII block characters (██ and "  ")
  const qrLines = [];
  qrLines.push('┌' + '──'.repeat(size + 2) + '┐');
  qrLines.push('│  ' + '  '.repeat(size) + '  │');
  
  for (let y = 0; y < size; y++) {
    let line = '│  ';
    for (let x = 0; x < size; x++) {
      line += grid[y][x] ? '██' : '  ';
    }
    line += '  │';
    qrLines.push(line);
  }
  
  qrLines.push('│  ' + '  '.repeat(size) + '  │');
  qrLines.push('└' + '──'.repeat(size + 2) + '┘');
  
  return qrLines.join('\n');
}

// 5. Large ASCII Digits for Clock
const asciiDigits = {
  '0': ['  ██████╗ ', ' ██╔═══██╗', ' ██║   ██║', ' ██║   ██║', ' ╚██████╔╝', '  ╚═════╝ '],
  '1': ['  ████╗   ', '  ╚═██║   ', '    ██║   ', '    ██║   ', '  ██████╗ ', '  ╚═════╝ '],
  '2': ['  ██████╗ ', ' ═══████║ ', '  █████╔╝ ', '  ██╔═══╝ ', '  ███████╗', '  ╚══════╝'],
  '3': ['  ██████╗ ', ' ════████║', '  █████╔╝ ', ' ═══████║ ', '  ██████╔╝', '  ╚═════╝ '],
  '4': ['  ██████╗ ', ' ██╔══██║ ', ' ███████║ ', ' ╚═══██║  ', '     ██║  ', '     ╚═╝  '],
  '5': ['  ███████╗', '  ██╔════╝', '  ███████╗', '  ╚════██║', '  ███████║', '  ╚══════╝'],
  '6': ['  ██████╗ ', ' ██╔════╝ ', ' ███████╗ ', ' ██╔══██║ ', ' ╚██████╔╝', '  ╚═════╝ '],
  '7': ['  ███████╗', '  ╚══███╔╝', '    ███╔╝ ', '   ███╔╝  ', '   ███║   ', '   ╚══╝   '],
  '8': ['  ██████╗ ', ' ██╔══██║ ', ' ╚██████╔╝', ' ██╔══██║ ', ' ╚██████╔╝', '  ╚═════╝ '],
  '9': ['  ██████╗ ', ' ██╔══██║ ', ' ╚███████║', ' ═══███╔╝ ', '   ███╔╝  ', '   ╚══╝   '],
  ':': ['   ', ' █ ', '   ', ' █ ', '   ', '   ']
};

export function getAsciiClock(hours, minutes, seconds) {
  const timeStr = `${hours}:${minutes}:${seconds}`;
  const lines = ['', '', '', '', '', ''];
  
  for (let i = 0; i < timeStr.length; i++) {
    const char = timeStr[i];
    const glyph = asciiDigits[char] || [' ', ' ', ' ', ' ', ' ', ' '];
    for (let lineIdx = 0; lineIdx < 6; lineIdx++) {
      lines[lineIdx] += glyph[lineIdx] + ' ';
    }
  }
  
  return lines.join('\n');
}
