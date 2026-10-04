/**
 * Script thiết kế lại giao diện cho 3 Project kiểm thử hiệu năng:
 * - Project 1k Tags (PRJ-1K-TAGS)
 * - Project 10k Tags (PRJ-10K-TAGS)
 * - Project 50k Tags (PRJ-50K-TAGS)
 *
 * YÊU CẦU:
 * - Xoá giao diện cũ hoàn toàn.
 * - Thiết kế lại bằng CHÍNH XÁC các widget có sẵn của ứng dụng FINE Designer.
 * - Tuyệt đối KHÔNG tự tạo widget riêng (không dùng OPC_UA_DASHBOARD hay custom widget).
 * - Sử dụng: PANEL, TEXT, DATETIME, LANGUAGE_SELECTOR, NAVIGATION_BUTTON,
 *            NUMERIC_VALUE, GAUGE, LINEAR_GAUGE, PROGRESS_BAR, TANK,
 *            MOTOR, PUMP, VALVE, FAN, CONVEYOR, CIRCUIT_BREAKER,
 *            REALTIME_TREND, TAG_TABLE, ALARM_LIST, ALARM_INFO, LED, INDICATOR.
 * - Gắn bindings đầy đủ vào các tags thực tế của dự án.
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const SCREEN_WIDTH = 1920;
const SCREEN_HEIGHT = 1080;
const BG_DARK = '#0B1220';

async function redesignProject(code, config) {
  console.log(`\n======================================================`);
  console.log(`  BẮT ĐẦU THIẾT KẾ LẠI GIAO DIỆN: ${config.title} (${code})`);
  console.log(`======================================================`);

  const project = await prisma.project.findUnique({
    where: { code },
    include: { screens: true },
  });

  if (!project) {
    console.error(`Không tìm thấy dự án với code: ${code}`);
    return;
  }

  // 1. Lấy danh sách tags có sẵn trong dự án để liên kết binding
  const allTags = await prisma.tag.findMany({
    where: { projectId: project.id },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, dataType: true, unit: true, config: true },
  });

  console.log(`Tìm thấy ${allTags.length.toLocaleString()} tags trong dự án.`);

  // Phân loại tags
  const tagsByUnit = {};
  const tagsByName = {};
  for (const t of allTags) {
    tagsByName[t.name] = t;
    const u = t.unit || 'NO_UNIT';
    if (!tagsByUnit[u]) tagsByUnit[u] = [];
    tagsByUnit[u].push(t);
  }

  const getTag = (name) => tagsByName[name] || allTags[0];
  const getTagByUnit = (unit, fallbackIndex = 0) => {
    const list = tagsByUnit[unit];
    if (list && list.length > 0) return list[fallbackIndex % list.length];
    return allTags[fallbackIndex % allTags.length];
  };

  // 2. XOÁ HOÀN TOÀN GIAO DIỆN CŨ (Xoá tất cả screens và cascade xoá widgets, bindings, actions)
  console.log(`-> Xoá sạch các màn hình và widgets cũ của ${project.name}...`);
  for (const s of project.screens) {
    // Xoá bindings & actions liên kết với widgets của màn hình này
    const widgets = await prisma.widget.findMany({ where: { screenId: s.id }, select: { id: true } });
    const widgetIds = widgets.map((w) => w.id);
    if (widgetIds.length > 0) {
      await prisma.widgetBinding.deleteMany({ where: { widgetId: { in: widgetIds } } });
      await prisma.widgetAction.deleteMany({ where: { widgetId: { in: widgetIds } } });
      await prisma.widgetTranslation.deleteMany({ where: { widgetId: { in: widgetIds } } });
      await prisma.widget.deleteMany({ where: { screenId: s.id } });
    }
    await prisma.screen.delete({ where: { id: s.id } });
  }

  // 3. TẠO 2 MÀN HÌNH CHUẨN: Main (Tổng Quan Vận Hành) và Details (Chi Tiết Phân Xưởng & Báo Động)
  const mainScreen = await prisma.screen.create({
    data: {
      projectId: project.id,
      name: 'Main',
      type: 'PAGE',
      width: SCREEN_WIDTH,
      height: SCREEN_HEIGHT,
      isStartup: true,
      background: BG_DARK,
      config: { showInNavigation: true, title: 'Tổng Quan Vận Hành' },
    },
  });

  const detailScreen = await prisma.screen.create({
    data: {
      projectId: project.id,
      name: 'Details',
      type: 'PAGE',
      width: SCREEN_WIDTH,
      height: SCREEN_HEIGHT,
      isStartup: false,
      background: BG_DARK,
      config: { showInNavigation: true, title: 'Chi Tiết & Báo Động' },
    },
  });

  console.log(`✓ Đã tạo 2 màn hình chuẩn: Main (${mainScreen.id}) & Details (${detailScreen.id})`);

  // =========================================================================
  // 4. THIẾT KẾ MÀN HÌNH MAIN (Tổng quan SCADA Dashboard)
  // =========================================================================
  console.log(`-> Đang dựng giao diện màn hình Main...`);

  // [Widget 1] Top Header Panel
  await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'PANEL',
      name: 'Top Header Bar',
      x: 20,
      y: 15,
      width: 1880,
      height: 65,
      zIndex: 1,
      config: {
        background: 'rgba(17, 28, 53, 0.95)',
        borderColor: '#1e293b',
        borderWidth: 1,
        radius: 10,
        shadow: false,
      },
    },
  });

  // [Widget 2] Header Title
  await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'TEXT',
      name: 'Header Title',
      x: 40,
      y: 28,
      width: 800,
      height: 40,
      zIndex: 10,
      config: {
        text: `FINE SCADA · ${config.title.toUpperCase()} (TỔNG QUAN)`,
        fontSize: 20,
        fontWeight: 'bold',
        color: config.themeColor,
      },
    },
  });

  // [Widget 3] Header Clock (DATETIME)
  await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'DATETIME',
      name: 'Đồng Hồ Thời Gian Thực',
      x: 1220,
      y: 28,
      width: 250,
      height: 40,
      zIndex: 10,
      config: {
        textColor: '#94a3b8',
        iconColor: config.themeColor,
      },
    },
  });

  // [Widget 4] Language Selector
  await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'LANGUAGE_SELECTOR',
      name: 'Bộ Chọn Ngôn Ngữ',
      x: 1485,
      y: 24,
      width: 50,
      height: 46,
      zIndex: 10,
      config: {},
    },
  });

  // [Widget 5] Navigation Button sang Details
  const navToDetails = await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'NAVIGATION_BUTTON',
      name: 'Nút Chuyển Màn Hình Details',
      x: 1555,
      y: 26,
      width: 325,
      height: 44,
      zIndex: 10,
      config: {
        text: 'Giám Sát Chi Tiết & Báo Động ➔',
        targetScreenId: detailScreen.id,
        background: 'rgba(30, 41, 59, 0.9)',
        textColor: config.themeColor,
        borderColor: config.themeColor,
      },
    },
  });
  await prisma.widgetAction.create({
    data: {
      widgetId: navToDetails.id,
      event: 'click',
      action: 'navigate_screen',
      target: detailScreen.id,
      config: {},
    },
  });

  // ROW 1: 4 KPI Summary Cards (NUMERIC_VALUE)
  const kpiTags = config.getKpiTags(allTags, tagsByName, getTagByUnit);

  const kpiDefs = [
    {
      title: config.kpiLabels[0],
      tag: kpiTags[0],
      unit: kpiTags[0]?.unit || '°C',
      icon: 'activity',
      iconColor: '#f43f5e',
      iconBg: 'rgba(244, 63, 94, 0.15)',
      trend: '+1.5%',
      decimals: 1,
    },
    {
      title: config.kpiLabels[1],
      tag: kpiTags[1],
      unit: kpiTags[1]?.unit || 'bar',
      icon: 'gauge',
      iconColor: '#06b6d4',
      iconBg: 'rgba(6, 182, 212, 0.15)',
      trend: 'Ổn định',
      decimals: 2,
    },
    {
      title: config.kpiLabels[2],
      tag: kpiTags[2],
      unit: kpiTags[2]?.unit || 'm³/h',
      icon: 'energy',
      iconColor: '#10b981',
      iconBg: 'rgba(16, 185, 129, 0.15)',
      trend: '+3.2%',
      decimals: 1,
    },
    {
      title: config.kpiLabels[3],
      tag: kpiTags[3],
      unit: kpiTags[3]?.unit || 'kW',
      icon: 'box',
      iconColor: '#a855f7',
      iconBg: 'rgba(168, 85, 247, 0.15)',
      trend: '+18 pcs/h',
      decimals: 0,
    },
  ];

  for (let i = 0; i < 4; i++) {
    const kpi = kpiDefs[i];
    const x = 20 + i * (455 + 20);
    // Background panel for KPI
    await prisma.widget.create({
      data: {
        screenId: mainScreen.id,
        type: 'PANEL',
        name: `KPI Panel ${i + 1}`,
        x,
        y: 95,
        width: 455,
        height: 110,
        zIndex: 1,
        config: {
          background: 'rgba(17, 28, 53, 0.85)',
          borderColor: '#1e293b',
          borderWidth: 1,
          radius: 12,
          shadow: false,
        },
      },
    });

    const kpiWidget = await prisma.widget.create({
      data: {
        screenId: mainScreen.id,
        type: 'NUMERIC_VALUE',
        name: `KPI ${kpi.title}`,
        x,
        y: 95,
        width: 455,
        height: 110,
        zIndex: 10,
        config: {
          label: `${kpi.title} (${kpi.tag.name})`,
          unit: kpi.unit,
          icon: kpi.icon,
          decimals: kpi.decimals,
          textColor: '#ffffff',
          labelColor: '#94a3b8',
          iconColor: kpi.iconColor,
          iconBackground: kpi.iconBg,
          trend: kpi.trend,
        },
      },
    });

    if (kpi.tag) {
      await prisma.widgetBinding.create({
        data: {
          widgetId: kpiWidget.id,
          property: 'value',
          tagId: kpi.tag.id,
          bindingType: 'READ',
        },
      });
    }
  }

  // ROW 2: DÂY CHUYỀN THIẾT BỊ CÔNG NGHIỆP & BỒN BỂ (MOTOR, PUMP, VALVE, FAN, CONVEYOR, TANK, GAUGE, PROGRESS_BAR)
  await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'PANEL',
      name: 'Container Thiết Bị & Quá Trình',
      x: 20,
      y: 220,
      width: 1880,
      height: 255,
      zIndex: 1,
      config: {
        title: `QUY TRÌNH SẢN XUẤT & ĐỘNG LỰC HỆ THỐNG (${config.subTitle})`,
        background: 'rgba(17, 28, 53, 0.85)',
        borderColor: '#1e293b',
        borderWidth: 1,
        radius: 12,
        titleColor: config.themeColor,
        dividerColor: '#1e293b',
      },
    },
  });

  // Thiết bị 1: MOTOR
  await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'MOTOR',
      name: 'Động cơ chính M-01',
      x: 45,
      y: 280,
      width: 150,
      height: 175,
      zIndex: 10,
      config: {
        label: 'Động Cơ Nghiền M-01',
        state: 'running',
        runningColor: '#10b981',
        stoppedColor: '#64748b',
        badgeBackground: 'rgba(16, 185, 129, 0.15)',
        badgeColor: '#10b981',
      },
    },
  });

  // Thiết bị 2: PUMP
  await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'PUMP',
      name: 'Bơm áp lực P-02',
      x: 215,
      y: 280,
      width: 150,
      height: 175,
      zIndex: 10,
      config: {
        label: 'Bơm Cao Áp P-02',
        state: 'running',
        runningColor: '#10b981',
        stoppedColor: '#64748b',
        badgeBackground: 'rgba(16, 185, 129, 0.15)',
        badgeColor: '#10b981',
      },
    },
  });

  // Thiết bị 3: VALVE
  await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'VALVE',
      name: 'Van điều tiết V-03',
      x: 385,
      y: 280,
      width: 150,
      height: 175,
      zIndex: 10,
      config: {
        label: 'Van Cấp Liệu V-03',
        state: 'open',
        runningColor: '#06b6d4',
        stoppedColor: '#64748b',
        badgeBackground: 'rgba(6, 182, 212, 0.15)',
        badgeColor: '#06b6d4',
      },
    },
  });

  // Thiết bị 4: FAN
  await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'FAN',
      name: 'Quạt giải nhiệt F-04',
      x: 555,
      y: 280,
      width: 150,
      height: 175,
      zIndex: 10,
      config: {
        label: 'Quạt Làm Mát F-04',
        state: 'running',
        runningColor: '#10b981',
        stoppedColor: '#64748b',
        badgeBackground: 'rgba(16, 185, 129, 0.15)',
        badgeColor: '#10b981',
      },
    },
  });

  // Thiết bị 5: CONVEYOR
  await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'CONVEYOR',
      name: 'Băng tải C-05',
      x: 725,
      y: 280,
      width: 150,
      height: 175,
      zIndex: 10,
      config: {
        label: 'Băng Tải Đóng Gói C-05',
        state: 'running',
        runningColor: '#10b981',
        stoppedColor: '#64748b',
        badgeBackground: 'rgba(16, 185, 129, 0.15)',
        badgeColor: '#10b981',
      },
    },
  });

  // Bồn bể 1: TANK
  const tankTag1 = config.getAnalogTag(allTags, 10);
  const tank1 = await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'TANK',
      name: 'Bồn chứa nguyên liệu T-01',
      x: 900,
      y: 270,
      width: 155,
      height: 190,
      zIndex: 10,
      config: {
        unit: '%',
        value: 72,
        fillColor: '#0284c7',
        tankBorderColor: '#334155',
        emptyColor: '#0f172a',
        textColor: '#f8fafc',
      },
    },
  });
  if (tankTag1) {
    await prisma.widgetBinding.create({
      data: {
        widgetId: tank1.id,
        property: 'value',
        tagId: tankTag1.id,
        bindingType: 'READ',
      },
    });
  }

  // Bồn bể 2: TANK
  const tankTag2 = config.getAnalogTag(allTags, 11);
  const tank2 = await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'TANK',
      name: 'Bồn thành phẩm T-02',
      x: 1075,
      y: 270,
      width: 155,
      height: 190,
      zIndex: 10,
      config: {
        unit: '%',
        value: 58,
        fillColor: '#0d9488',
        tankBorderColor: '#334155',
        emptyColor: '#0f172a',
        textColor: '#f8fafc',
      },
    },
  });
  if (tankTag2) {
    await prisma.widgetBinding.create({
      data: {
        widgetId: tank2.id,
        property: 'value',
        tagId: tankTag2.id,
        bindingType: 'READ',
      },
    });
  }

  // Đồng hồ đo 1: GAUGE
  const gaugeTag1 = config.getAnalogTag(allTags, 12);
  const gauge1 = await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'GAUGE',
      name: 'Đồng hồ áp lực Lò nung',
      x: 1255,
      y: 275,
      width: 195,
      height: 85,
      zIndex: 10,
      config: {
        min: 0,
        max: 100,
        unit: ' bar',
        value: 48,
        color: '#f43f5e',
        trackColor: '#1e293b',
        textColor: '#ffffff',
      },
    },
  });
  if (gaugeTag1) {
    await prisma.widgetBinding.create({
      data: {
        widgetId: gauge1.id,
        property: 'value',
        tagId: gaugeTag1.id,
        bindingType: 'READ',
      },
    });
  }

  // Đồng hồ đo 2: GAUGE
  const gaugeTag2 = config.getAnalogTag(allTags, 13);
  const gauge2 = await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'GAUGE',
      name: 'Đồng hồ lưu lượng khí nén',
      x: 1255,
      y: 375,
      width: 195,
      height: 85,
      zIndex: 10,
      config: {
        min: 0,
        max: 200,
        unit: ' m³/h',
        value: 125,
        color: '#06b6d4',
        trackColor: '#1e293b',
        textColor: '#ffffff',
      },
    },
  });
  if (gaugeTag2) {
    await prisma.widgetBinding.create({
      data: {
        widgetId: gauge2.id,
        property: 'value',
        tagId: gaugeTag2.id,
        bindingType: 'READ',
      },
    });
  }

  // Thanh đo tuyến tính: LINEAR_GAUGE
  const linearTag = config.getAnalogTag(allTags, 14);
  const linearGauge = await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'LINEAR_GAUGE',
      name: 'Thanh đo phụ tải động cơ',
      x: 1475,
      y: 285,
      width: 405,
      height: 70,
      zIndex: 10,
      config: {
        min: 0,
        max: 100,
        value: 68,
        unit: '%',
        label: 'Phụ Tải Động Cơ Toàn Tuyến',
        color: '#10b981',
        textColor: '#ffffff',
      },
    },
  });
  if (linearTag) {
    await prisma.widgetBinding.create({
      data: {
        widgetId: linearGauge.id,
        property: 'value',
        tagId: linearTag.id,
        bindingType: 'READ',
      },
    });
  }

  // Thanh tiến độ: PROGRESS_BAR
  const progressTag = config.getAnalogTag(allTags, 15);
  const progressBar = await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'PROGRESS_BAR',
      name: 'Hiệu suất vận hành OEE',
      x: 1475,
      y: 375,
      width: 405,
      height: 70,
      zIndex: 10,
      config: {
        min: 0,
        max: 100,
        value: 86,
        label: 'Hiệu Suất Tổng Thể Nhà Máy (OEE)',
        unit: '%',
        color: '#8b5cf6',
        trackColor: '#1e293b',
        textColor: '#ffffff',
      },
    },
  });
  if (progressTag) {
    await prisma.widgetBinding.create({
      data: {
        widgetId: progressBar.id,
        property: 'value',
        tagId: progressTag.id,
        bindingType: 'READ',
      },
    });
  }

  // ROW 3: ĐỒ THỊ XU HƯỚNG REALTIME & BẢNG GIÁM SÁT TAG_TABLE (y: 490, height: 570)
  // 1. Biểu đồ xu hướng (REALTIME_TREND)
  const trendTag = config.getTrendTag(allTags);
  const trendWidget = await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'REALTIME_TREND',
      name: 'Đồ thị xu hướng phụ tải',
      x: 20,
      y: 490,
      width: 925,
      height: 570,
      zIndex: 10,
      config: {
        title: `Đồ Thị Xu Hướng Vận Hành Trực Tuyến (${trendTag.name})`,
        color: config.themeColor,
        points: 40,
        interval: 1000,
        textColor: '#ffffff',
        gridColor: '#1e293b',
      },
    },
  });
  if (trendTag) {
    await prisma.widgetBinding.create({
      data: {
        widgetId: trendWidget.id,
        property: 'value',
        tagId: trendTag.id,
        bindingType: 'READ',
      },
    });
  }

  // 2. Bảng giám sát TAG_TABLE
  const tableTags = config.getTableTags(allTags, tagsByName);
  const tableRows = [];
  for (let i = 0; i < tableTags.length; i++) {
    const t = tableTags[i];
    const rowId = `r${i + 1}`;
    tableRows.push({
      id: rowId,
      cells: {
        code: { text: t.name },
        desc: { text: t.config?.displayName || `Thông số ${t.name}` },
        group: { text: t.config?.group || t.config?.area || 'Toàn Tuyến' },
        unit: { text: t.unit || '-' },
        value: { text: '--' },
      },
    });
  }

  const tagTableWidget = await prisma.widget.create({
    data: {
      screenId: mainScreen.id,
      type: 'TAG_TABLE',
      name: 'Bảng theo dõi điểm đo trực tiếp',
      x: 965,
      y: 490,
      width: 935,
      height: 570,
      zIndex: 10,
      config: {
        title: `Bảng Giám Sát Điểm Đo Vận Hành Trực Tuyến (Mẫu ${tableTags.length} Tags)`,
        columns: [
          { id: 'code', label: 'Mã Tag', kind: 'text' },
          { id: 'desc', label: 'Tên Điểm Đo / Thiết Bị', kind: 'text' },
          { id: 'group', label: 'Phân Xưởng / Nhóm', kind: 'text' },
          { id: 'unit', label: 'Đơn Vị', kind: 'text' },
          { id: 'value', label: 'Giá Trị Live', kind: 'value', align: 'right' },
        ],
        rows: tableRows,
      },
    },
  });

  // Liên kết binding từng dòng của bảng với tag thực tế
  for (let i = 0; i < tableTags.length; i++) {
    const rowId = `r${i + 1}`;
    const prop = `cell_${rowId}_value`;
    await prisma.widgetBinding.create({
      data: {
        widgetId: tagTableWidget.id,
        property: prop,
        tagId: tableTags[i].id,
        bindingType: 'READ',
      },
    });
  }

  console.log(`✓ Đã thiết kế hoàn thiện màn hình Main.`);

  // =========================================================================
  // 5. THIẾT KẾ MÀN HÌNH DETAILS (Chi Tiết Phân Xưởng & Báo Động)
  // =========================================================================
  console.log(`-> Đang dựng giao diện màn hình Details...`);

  // [Widget 1] Top Header Panel
  await prisma.widget.create({
    data: {
      screenId: detailScreen.id,
      type: 'PANEL',
      name: 'Details Top Header Bar',
      x: 20,
      y: 15,
      width: 1880,
      height: 65,
      zIndex: 1,
      config: {
        background: 'rgba(17, 28, 53, 0.95)',
        borderColor: '#1e293b',
        borderWidth: 1,
        radius: 10,
        shadow: false,
      },
    },
  });

  // [Widget 2] Header Title
  await prisma.widget.create({
    data: {
      screenId: detailScreen.id,
      type: 'TEXT',
      name: 'Details Header Title',
      x: 40,
      y: 28,
      width: 800,
      height: 40,
      zIndex: 10,
      config: {
        text: `FINE SCADA · ${config.title.toUpperCase()} (CHI TIẾT & BÁO ĐỘNG)`,
        fontSize: 20,
        fontWeight: 'bold',
        color: config.themeColor,
      },
    },
  });

  // [Widget 3] Header Clock
  await prisma.widget.create({
    data: {
      screenId: detailScreen.id,
      type: 'DATETIME',
      name: 'Đồng Hồ Details',
      x: 1220,
      y: 28,
      width: 250,
      height: 40,
      zIndex: 10,
      config: {
        textColor: '#94a3b8',
        iconColor: config.themeColor,
      },
    },
  });

  // [Widget 4] Language Selector
  await prisma.widget.create({
    data: {
      screenId: detailScreen.id,
      type: 'LANGUAGE_SELECTOR',
      name: 'Bộ Chọn Ngôn Ngữ Details',
      x: 1485,
      y: 24,
      width: 50,
      height: 46,
      zIndex: 10,
      config: {},
    },
  });

  // [Widget 5] Navigation Button quay lại Main
  const navToMain = await prisma.widget.create({
    data: {
      screenId: detailScreen.id,
      type: 'NAVIGATION_BUTTON',
      name: 'Nút Quay Lại Màn Hình Main',
      x: 1555,
      y: 26,
      width: 325,
      height: 44,
      zIndex: 10,
      config: {
        text: '⬅ Quay Lại Tổng Quan Main',
        targetScreenId: mainScreen.id,
        background: 'rgba(30, 41, 59, 0.9)',
        textColor: config.themeColor,
        borderColor: config.themeColor,
      },
    },
  });
  await prisma.widgetAction.create({
    data: {
      widgetId: navToMain.id,
      event: 'click',
      action: 'navigate_screen',
      target: mainScreen.id,
      config: {},
    },
  });

  // Cột trái: Bảng phân tích chi tiết các nhóm/phân xưởng (TAG_TABLE)
  const detailTableTags = config.getDetailTableTags(allTags, tagsByName);
  const detailRows = [];
  for (let i = 0; i < detailTableTags.length; i++) {
    const t = detailTableTags[i];
    const rowId = `r${i + 1}`;
    detailRows.push({
      id: rowId,
      cells: {
        tag: { text: t.name },
        area: { text: t.config?.group || t.config?.area || 'Phân Xưởng' },
        type: { text: t.dataType },
        unit: { text: t.unit || '-' },
        val: { text: '--' },
      },
    });
  }

  const detailTagTable = await prisma.widget.create({
    data: {
      screenId: detailScreen.id,
      type: 'TAG_TABLE',
      name: 'Bảng theo dõi phân xưởng mở rộng',
      x: 20,
      y: 95,
      width: 950,
      height: 620,
      zIndex: 10,
      config: {
        title: 'Bảng Phân Tích Thông Số Chi Tiết Phân Xưởng',
        columns: [
          { id: 'tag', label: 'Tên Tag', kind: 'text' },
          { id: 'area', label: 'Khu Vực / Nhóm', kind: 'text' },
          { id: 'type', label: 'Kiểu Dữ Liệu', kind: 'text' },
          { id: 'unit', label: 'Đơn Vị', kind: 'text' },
          { id: 'val', label: 'Giá Trị Trực Tiếp', kind: 'value', align: 'right' },
        ],
        rows: detailRows,
      },
    },
  });

  for (let i = 0; i < detailTableTags.length; i++) {
    const rowId = `r${i + 1}`;
    const prop = `cell_${rowId}_val`;
    await prisma.widgetBinding.create({
      data: {
        widgetId: detailTagTable.id,
        property: prop,
        tagId: detailTableTags[i].id,
        bindingType: 'READ',
      },
    });
  }

  // Cột phải trên: Danh sách báo động hệ thống (ALARM_LIST)
  await prisma.widget.create({
    data: {
      screenId: detailScreen.id,
      type: 'ALARM_LIST',
      name: 'Danh Sách Cảnh Báo',
      x: 990,
      y: 95,
      width: 910,
      height: 380,
      zIndex: 10,
      config: {
        title: 'Danh Sách Cảnh Báo & Sự Cố Hệ Thống (Active Alarms)',
        rows: [
          {
            time: '13:42:10',
            level: 'HIGH',
            source: 'Cụm Lò Nung Số 1',
            message: 'Nhiệt độ vùng buồng đốt vượt ngưỡng an toàn 125°C',
          },
          {
            time: '13:35:48',
            level: 'MEDIUM',
            source: 'Đường Ống Khí Nén P-02',
            message: 'Áp suất dao động bất thường > 45 bar',
          },
          {
            time: '13:20:15',
            level: 'LOW',
            source: 'Quạt Giải Nhiệt F-04',
            message: 'Tấm lọc bụi lưu lượng giảm, cần bảo dưỡng',
          },
          {
            time: '13:05:00',
            level: 'INFO',
            source: 'Trạm Cung Cấp Điện',
            message: 'Hệ thống chuyển đổi nguồn điện lưới thành công',
          },
        ],
      },
    },
  });

  // Cột phải giữa: Banner cảnh báo khẩn cấp (ALARM_INFO)
  await prisma.widget.create({
    data: {
      screenId: detailScreen.id,
      type: 'ALARM_INFO',
      name: 'Banner Cảnh Báo Khẩn',
      x: 990,
      y: 490,
      width: 910,
      height: 105,
      zIndex: 10,
      config: {
        title: 'Cảnh Báo Vận Hành - Mức Độ Cao (Khu Vực A)',
        message: 'Áp suất vượt định mức tại đường ống cung cấp chính. Đang duy trì van xả tự động.',
        severity: 'HIGH',
        source: 'Hệ Thống Bơm & Ống Dẫn',
        time: '13:42:10',
      },
    },
  });

  // Hàng đèn báo & trạng thái (LED & INDICATOR)
  await prisma.widget.create({
    data: {
      screenId: detailScreen.id,
      type: 'INDICATOR',
      name: 'Chỉ báo trạng thái hệ thống',
      x: 990,
      y: 610,
      width: 280,
      height: 45,
      zIndex: 10,
      config: {
        label: 'Nguồn Điện Chính 3 Pha: BÌNH THƯỜNG',
        active: true,
        colorOn: '#22c55e',
        colorOff: '#475569',
        textColor: '#e2e8f0',
      },
    },
  });

  await prisma.widget.create({
    data: {
      screenId: detailScreen.id,
      type: 'LED',
      name: 'Đèn báo kết nối PLC',
      x: 1290,
      y: 610,
      width: 280,
      height: 45,
      zIndex: 10,
      config: {
        label: 'Kết Nối OPC UA: TRỰC TUYẾN',
        active: true,
        colorOn: '#22c55e',
        colorOff: '#475569',
        textColor: '#e2e8f0',
      },
    },
  });

  await prisma.widget.create({
    data: {
      screenId: detailScreen.id,
      type: 'LED',
      name: 'Đèn báo van an toàn',
      x: 1590,
      y: 610,
      width: 310,
      height: 45,
      zIndex: 10,
      config: {
        label: 'Hệ Thống An Toàn Khẩn Cấp: SẴN SÀNG',
        active: true,
        colorOn: '#38bdf8',
        colorOff: '#475569',
        textColor: '#e2e8f0',
      },
    },
  });

  // Hàng dưới cùng (y: 730, height: 330): 4 Panel phân xưởng với GAUGE và LINEAR_GAUGE
  const sectionPanel = await prisma.widget.create({
    data: {
      screenId: detailScreen.id,
      type: 'PANEL',
      name: 'Container Phân Xưởng',
      x: 20,
      y: 730,
      width: 1880,
      height: 330,
      zIndex: 1,
      config: {
        title: 'ĐIỀU ĐỘ PHỤ TẢI & ÁP SUẤT CÁC PHÂN ĐOẠN SẢN XUẤT',
        background: 'rgba(17, 28, 53, 0.85)',
        borderColor: '#1e293b',
        borderWidth: 1,
        radius: 12,
        titleColor: config.themeColor,
        dividerColor: '#1e293b',
      },
    },
  });

  for (let s = 0; s < 4; s++) {
    const sx = 40 + s * 460;
    const aTag = config.getAnalogTag(allTags, 20 + s);

    // Mini Gauge
    const miniGauge = await prisma.widget.create({
      data: {
        screenId: detailScreen.id,
        type: 'GAUGE',
        name: `Đo Phân Xưởng ${s + 1}`,
        x: sx,
        y: 790,
        width: 430,
        height: 100,
        zIndex: 10,
        config: {
          min: 0,
          max: 100,
          unit: ' bar',
          value: 40 + s * 12,
          color: s % 2 === 0 ? '#38bdf8' : '#10b981',
          trackColor: '#1e293b',
          textColor: '#ffffff',
        },
      },
    });
    if (aTag) {
      await prisma.widgetBinding.create({
        data: {
          widgetId: miniGauge.id,
          property: 'value',
          tagId: aTag.id,
          bindingType: 'READ',
        },
      });
    }

    // Mini Progress Bar
    const miniProg = await prisma.widget.create({
      data: {
        screenId: detailScreen.id,
        type: 'PROGRESS_BAR',
        name: `Tải Phân Xưởng ${s + 1}`,
        x: sx,
        y: 910,
        width: 430,
        height: 75,
        zIndex: 10,
        config: {
          min: 0,
          max: 100,
          value: 65 + s * 7,
          label: `Hiệu Năng Phân Đoạn ${s + 1} (${aTag?.name || 'Tag'})`,
          unit: '%',
          color: s % 2 === 0 ? '#38bdf8' : '#8b5cf6',
          trackColor: '#1e293b',
          textColor: '#ffffff',
        },
      },
    });
    if (aTag) {
      await prisma.widgetBinding.create({
        data: {
          widgetId: miniProg.id,
          property: 'value',
          tagId: aTag.id,
          bindingType: 'READ',
        },
      });
    }
  }

  console.log(`✓ Đã thiết kế hoàn thiện màn hình Details.`);
}

// Cấu hình cụ thể cho từng dự án
const PROJECTS_REBUILD = [
    {
      code: 'PRJ-1K-TAGS',
      title: 'Hệ Thống Giám Sát 1.000 Tags',
      subTitle: 'Khu Vực A, B, C',
      themeColor: '#38bdf8',
      kpiLabels: [
        'Nhiệt Độ Lò Nung A',
        'Áp Suất Tuyến Chính',
        'Lưu Lượng Cấp Liệu B',
        'Tổng Sản Lượng Khu C',
      ],
      getKpiTags: (allTags, tagsByName, getTagByUnit) => [
        tagsByName['Tag0001'] || allTags[0],
        tagsByName['Tag0002'] || allTags[1],
        tagsByName['Tag0335'] || allTags[334] || allTags[2],
        tagsByName['Tag0673'] || allTags[672] || allTags[3],
      ],
      getAnalogTag: (allTags, idx) => allTags[idx % allTags.length],
      getTrendTag: (allTags) => allTags[0],
      getTableTags: (allTags) => allTags.slice(0, 10),
      getDetailTableTags: (allTags) => [
        ...allTags.slice(10, 18),
        ...allTags.slice(340, 346),
        ...allTags.slice(675, 681),
      ].slice(0, 15),
    },
    {
      code: 'PRJ-10K-TAGS',
      title: 'Trung Tâm Điều Hành 10.000 Tags',
      subTitle: '20 Nhóm Phân Xưởng',
      themeColor: '#06b6d4',
      kpiLabels: [
        'Nhiệt Độ Cụm Nhóm 01',
        'Áp Suất Khí Nén Nhóm 02',
        'Lưu Lượng Nước Nhóm 03',
        'Tốc Độ Động Lực Nhóm 04',
      ],
      getKpiTags: (allTags, tagsByName, getTagByUnit) => [
        tagsByName['Tag00001'] || allTags[0],
        tagsByName['Tag00501'] || allTags[500] || allTags[1],
        tagsByName['Tag01001'] || allTags[1000] || allTags[2],
        tagsByName['Tag01501'] || allTags[1500] || allTags[3],
      ],
      getAnalogTag: (allTags, idx) => allTags[(idx * 200) % allTags.length],
      getTrendTag: (allTags) => allTags[0],
      getTableTags: (allTags, tagsByName) => [
        tagsByName['Tag00001'],
        tagsByName['Tag00501'],
        tagsByName['Tag01001'],
        tagsByName['Tag01501'],
        tagsByName['Tag02001'],
        tagsByName['Tag02501'],
        tagsByName['Tag03001'],
        tagsByName['Tag03501'],
        tagsByName['Tag04001'],
        tagsByName['Tag04501'],
      ].filter(Boolean),
      getDetailTableTags: (allTags, tagsByName) => [
        tagsByName['Tag05001'],
        tagsByName['Tag05501'],
        tagsByName['Tag06001'],
        tagsByName['Tag06501'],
        tagsByName['Tag07001'],
        tagsByName['Tag07501'],
        tagsByName['Tag08001'],
        tagsByName['Tag08501'],
        tagsByName['Tag09001'],
        tagsByName['Tag09501'],
      ].filter(Boolean),
    },
    {
      code: 'PRJ-50K-TAGS',
      title: 'Tổ Hợp Mega SCADA 50.000 Tags',
      subTitle: '100 Nhóm Phân Xưởng Toàn Nhà Máy',
      themeColor: '#10b981',
      kpiLabels: [
        'Nhiệt Độ Lò Cao G01',
        'Áp Suất Mạng Lưới G11',
        'Lưu Lượng Tuần Hoàn G21',
        'Tổng Chu Kỳ Vận Hành G61',
      ],
      getKpiTags: (allTags, tagsByName, getTagByUnit) => [
        tagsByName['Tag00001'] || allTags[0],
        tagsByName['Tag05001'] || allTags[5000] || allTags[1],
        tagsByName['Tag10001'] || allTags[10000] || allTags[2],
        tagsByName['Tag30001'] || allTags[30000] || allTags[3],
      ],
      getAnalogTag: (allTags, idx) => allTags[(idx * 1000) % allTags.length],
      getTrendTag: (allTags) => allTags[0],
      getTableTags: (allTags, tagsByName) => [
        tagsByName['Tag00001'],
        tagsByName['Tag05001'],
        tagsByName['Tag10001'],
        tagsByName['Tag15001'],
        tagsByName['Tag20001'],
        tagsByName['Tag25001'],
        tagsByName['Tag30001'],
        tagsByName['Tag35001'],
        tagsByName['Tag40001'],
        tagsByName['Tag45001'],
      ].filter(Boolean),
      getDetailTableTags: (allTags, tagsByName) => [
        tagsByName['Tag00002'],
        tagsByName['Tag05002'],
        tagsByName['Tag10002'],
        tagsByName['Tag15002'],
        tagsByName['Tag20002'],
        tagsByName['Tag25002'],
        tagsByName['Tag30002'],
        tagsByName['Tag35002'],
        tagsByName['Tag40002'],
        tagsByName['Tag45002'],
      ].filter(Boolean),
    },
  ];

async function main() {
  const startedAt = Date.now();
  console.log(`\n****************************************************************`);
  console.log(`  BẮT ĐẦU XOÁ & THIẾT KẾ LẠI GIAO DIỆN 3 DỰ ÁN KIỂM THỬ HIỆU NĂNG`);
  console.log(`  (Chỉ sử dụng các widget chuẩn có sẵn của FINE Designer)`);
  console.log(`****************************************************************\n`);

  for (const item of PROJECTS_REBUILD) {
    await redesignProject(item.code, item);
  }

  const durationSec = ((Date.now() - startedAt) / 1000).toFixed(2);
  console.log(`\n======================================================`);
  console.log(`  HOÀN TẤT THIẾT KẾ LẠI GIAO DIỆN 3 PROJECTS! (${durationSec}s)`);
  console.log(`======================================================\n`);
}

module.exports = { redesignProject, main, PROJECTS_REBUILD };

if (require.main === module) {
  main()
    .catch((err) => {
      console.error('Lỗi khi thiết kế lại giao diện:', err);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
