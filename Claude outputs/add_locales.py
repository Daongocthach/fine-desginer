import sys
L = {
'vi': dict(group='Nhà máy mẫu', items={
 'factoryEquipment': ('Trang thiết bị', 'Lưới 5 hàng thẻ máy (ảnh, tên, trạng thái chạy/dừng); bấm vào thẻ mở popup chi tiết: trạng thái, mã máy, người đứng tên.'),
 'factorySettings': ('Trang cài đặt', 'Đổi ngôn ngữ, dừng/tiếp tục lắng nghe dữ liệu và các nút hệ thống.'),
 'factoryTrends': ('Trang xu hướng', 'Biểu đồ tròn, cột và miền; gán tag để dữ liệu chạy thật.'),
 'factoryHistory': ('Trang lịch sử', 'Bảng lịch sử thiết bị với ô tìm kiếm và bộ lọc trạng thái ở header.'),
}, f={
 'kindCnc':'Máy CNC','kindPump':'Máy bơm','kindFan':'Quạt hút','kindConveyor':'Băng tải','kindOven':'Lò sấy',
 'equipmentTitle':'Thiết bị','equipmentSubtitle':'Bấm vào một máy để xem chi tiết','image':'Ảnh','detail':'Chi tiết',
 'status':'Trạng thái','machineCode':'Mã máy','machineName':'Tên máy','owner':'Người đứng tên',
 'settingsTitle':'Cài đặt','settingsSubtitle':'Ngôn ngữ, kết nối dữ liệu và hệ thống',
 'languageTitle':'Ngôn ngữ','languageHint':'Chọn ngôn ngữ hiển thị cho toàn bộ giao diện vận hành.','languageCurrent':'Bấm biểu tượng để đổi ngôn ngữ.',
 'listenTitle':'Lắng nghe dữ liệu','listenHint':'Tạm dừng nhận dữ liệu từ thiết bị khi bảo trì hoặc kiểm tra.','listenState':'Kết nối dữ liệu',
 'listening':'Đang lắng nghe','notListening':'Đã dừng','stopListening':'Dừng lắng nghe','resumeListening':'Tiếp tục lắng nghe',
 'systemTitle':'Hệ thống','systemHint':'Các thao tác chung của ứng dụng.','refresh':'Làm mới dữ liệu','save':'Lưu cài đặt','reset':'Khôi phục mặc định',
 'trendTitle':'Xu hướng','trendSubtitle':'Tình trạng và sản lượng thiết bị theo thời gian thực',
 'pieTitle':'Tỷ lệ trạng thái máy','barTitle':'Sản lượng theo dây chuyền','areaTitle':'Sản lượng & điện năng',
 'running':'Đang chạy','stopped':'Dừng','maintenance':'Bảo trì','unitPieces':'sp','line':'Dây chuyền {{index}}',
 'outputSeries':'Sản lượng','energySeries':'Điện năng',
 'historyTitle':'Lịch sử','historySubtitle':'Nhật ký bật/dừng của thiết bị','historyTable':'Lịch sử hoạt động',
 'search':'Tìm kiếm','searchPlaceholder':'Tìm theo mã máy, tên máy, người đứng tên…','statusFilter':'Lọc trạng thái','allStatuses':'Tất cả trạng thái',
 'colTime':'Thời gian','colNote':'Ghi chú','noteStart':'Khởi động ca','noteStop':'Dừng theo lệnh','noteMaintenance':'Bảo trì định kỳ','noteOverload':'Dừng do quá tải',
}),
'en': dict(group='Factory sample', items={
 'factoryEquipment': ('Equipment page', 'Grid of 5 rows of machine cards (image, name, running/stopped); clicking a card opens a detail popup: status, machine code, owner.'),
 'factorySettings': ('Settings page', 'Change language, stop/resume data listening and system buttons.'),
 'factoryTrends': ('Trends page', 'Pie, bar and area charts; bind tags for live data.'),
 'factoryHistory': ('History page', 'Equipment history table with a search box and status filter in the header.'),
}, f={
 'kindCnc':'CNC machine','kindPump':'Pump','kindFan':'Exhaust fan','kindConveyor':'Conveyor','kindOven':'Dryer',
 'equipmentTitle':'Equipment','equipmentSubtitle':'Click a machine to see its details','image':'Image','detail':'Details',
 'status':'Status','machineCode':'Machine code','machineName':'Machine name','owner':'Owner',
 'settingsTitle':'Settings','settingsSubtitle':'Language, data connection and system',
 'languageTitle':'Language','languageHint':'Choose the display language of the operator interface.','languageCurrent':'Click the icon to change the language.',
 'listenTitle':'Data listening','listenHint':'Pause receiving device data during maintenance or checks.','listenState':'Data connection',
 'listening':'Listening','notListening':'Stopped','stopListening':'Stop listening','resumeListening':'Resume listening',
 'systemTitle':'System','systemHint':'General application actions.','refresh':'Refresh data','save':'Save settings','reset':'Restore defaults',
 'trendTitle':'Trends','trendSubtitle':'Live machine status and output',
 'pieTitle':'Machine status share','barTitle':'Output by line','areaTitle':'Output & energy',
 'running':'Running','stopped':'Stopped','maintenance':'Maintenance','unitPieces':'pcs','line':'Line {{index}}',
 'outputSeries':'Output','energySeries':'Energy',
 'historyTitle':'History','historySubtitle':'Machine start/stop log','historyTable':'Activity history',
 'search':'Search','searchPlaceholder':'Search by code, machine name, owner…','statusFilter':'Status filter','allStatuses':'All statuses',
 'colTime':'Time','colNote':'Note','noteStart':'Shift start','noteStop':'Stopped by command','noteMaintenance':'Scheduled maintenance','noteOverload':'Stopped by overload',
}),
'zh': dict(group='工厂示例', items={
 'factoryEquipment': ('设备页', '5 行设备卡片（图片、名称、运行/停止）；点击卡片打开详情弹窗：状态、设备编号、负责人。'),
 'factorySettings': ('设置页', '切换语言、停止/恢复数据监听及系统按钮。'),
 'factoryTrends': ('趋势页', '饼图、柱状图和面积图；绑定标签以显示实时数据。'),
 'factoryHistory': ('历史页', '设备历史表，表头带搜索框和状态筛选。'),
}, f={
 'kindCnc':'CNC 机床','kindPump':'水泵','kindFan':'排风机','kindConveyor':'输送带','kindOven':'烘干炉',
 'equipmentTitle':'设备','equipmentSubtitle':'点击设备查看详情','image':'图片','detail':'详情',
 'status':'状态','machineCode':'设备编号','machineName':'设备名称','owner':'负责人',
 'settingsTitle':'设置','settingsSubtitle':'语言、数据连接与系统',
 'languageTitle':'语言','languageHint':'选择操作界面的显示语言。','languageCurrent':'点击图标切换语言。',
 'listenTitle':'数据监听','listenHint':'维护或检查时暂停接收设备数据。','listenState':'数据连接',
 'listening':'监听中','notListening':'已停止','stopListening':'停止监听','resumeListening':'恢复监听',
 'systemTitle':'系统','systemHint':'应用的通用操作。','refresh':'刷新数据','save':'保存设置','reset':'恢复默认',
 'trendTitle':'趋势','trendSubtitle':'设备状态与产量实时显示',
 'pieTitle':'设备状态占比','barTitle':'各产线产量','areaTitle':'产量与能耗',
 'running':'运行','stopped':'停止','maintenance':'维护','unitPieces':'件','line':'产线 {{index}}',
 'outputSeries':'产量','energySeries':'能耗',
 'historyTitle':'历史','historySubtitle':'设备启停日志','historyTable':'运行历史',
 'search':'搜索','searchPlaceholder':'按编号、名称、负责人搜索…','statusFilter':'状态筛选','allStatuses':'全部状态',
 'colTime':'时间','colNote':'备注','noteStart':'班次启动','noteStop':'按指令停止','noteMaintenance':'定期维护','noteOverload':'过载停机',
}),
}
def q(v): return "'" + v.replace("\\","\\\\").replace("'","\\'") + "'"
for lang, d in L.items():
    path = sys.argv[1] + f'/{lang}.ts'
    lines = open(path).read().split('\n')
    # templates block: find '      scada: {' inside templates
    si = next(i for i,l in enumerate(lines) if l == '      scada: {')
    assert lines[si-1] == '      },', lines[si-1]
    items = []
    for k,(n,desc) in d['items'].items():
        items += [f'        {k}: {{', f'          name: {q(n)},', f'          description:', f'            {q(desc)},', '        },']
    factory = ['      factory: {'] + [f'        {k}: {q(v)},' for k,v in d['f'].items()] + ['      },']
    lines = lines[:si-1] + items + lines[si-1:si] + factory + lines[si:]
    # group label in templatesTab.groups (first 'groups: {' before si)
    gi = max(i for i,l in enumerate(lines[:si]) if l.strip() == 'groups: {')
    j = next(i for i in range(gi, gi+10) if lines[i].strip().startswith('screens:'))
    lines.insert(j+1, f"        factory: {q(d['group'])},")
    open(path,'w').write('\n'.join(lines))
    print(lang, 'ok', si)
