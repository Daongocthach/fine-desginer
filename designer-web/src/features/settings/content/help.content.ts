import type { DesignerShortcut, HelpCenterContent } from '../types/support-content.types'
import type { LocalizedContent } from '../utils/localized-content'

/** Shortcuts handled by the designer (use-keyboard-shortcuts.ts and the canvas). */
export const DESIGNER_SHORTCUTS: readonly DesignerShortcut[] = [
  { id: 'save', combos: [['Mod', 'S']] },
  { id: 'undo', combos: [['Mod', 'Z']] },
  {
    id: 'redo',
    combos: [
      ['Mod', 'Shift', 'Z'],
      ['Mod', 'Y'],
    ],
  },
  {
    id: 'copyPaste',
    combos: [
      ['Mod', 'C'],
      ['Mod', 'V'],
    ],
  },
  { id: 'duplicate', combos: [['Mod', 'D']] },
  { id: 'selectAll', combos: [['Mod', 'A']] },
  { id: 'delete', combos: [['Delete'], ['Backspace']] },
  { id: 'clearSelection', combos: [['Esc']] },
  { id: 'nudge', combos: [['arrows']] },
  { id: 'nudgeLarge', combos: [['Shift', 'arrows']] },
  {
    id: 'zoom',
    combos: [
      ['Mod', '+'],
      ['Mod', '−'],
    ],
  },
  { id: 'zoomReset', combos: [['Mod', '0']] },
  { id: 'zoomWheel', combos: [['Mod', 'wheel']] },
  { id: 'leftSidebar', combos: [['Mod', 'B']] },
  {
    id: 'rightSidebar',
    combos: [
      ['Mod', '\\'],
      ['Mod', 'Shift', 'B'],
    ],
  },
]

export const HELP_CONTENT: LocalizedContent<HelpCenterContent> = {
  vi: {
    guides: [
      {
        id: 'firstProject',
        title: 'Tạo dự án đầu tiên',
        description: 'Khởi tạo dự án và màn hình để bắt đầu thiết kế.',
        steps: [
          'Mở trang Dự án và chọn Tạo dự án. Tài khoản cần quyền tạo dự án.',
          'Nhập tên và mô tả hệ thống, rồi chọn Tạo dự án. Mã dự án được sinh tự động.',
          'Mở dự án trong trình thiết kế. Màn hình đầu tiên được tạo sẵn và là màn hình khởi động.',
          'Thêm các màn hình khác trong tab Màn hình ở thanh bên trái.',
        ],
      },
      {
        id: 'designScreen',
        title: 'Thiết kế màn hình',
        description: 'Kéo thả tiện ích, chỉnh thuộc tính và liên kết dữ liệu.',
        steps: [
          'Kéo tiện ích từ Thư viện Tiện ích ở thanh bên trái vào canvas.',
          'Chọn tiện ích để chỉnh vị trí, kích thước, màu sắc và nội dung ở thanh bên phải.',
          'Mở tab Liên kết biến để gắn thuộc tính của tiện ích với một tag của dự án.',
          'Thay đổi được lưu tự động. Chọn Xem trước để kiểm tra màn hình.',
        ],
      },
      {
        id: 'connectData',
        title: 'Kết nối dữ liệu',
        description: 'Đưa giá trị từ máy chủ OPC UA lên màn hình.',
        steps: [
          'Người có quyền quản lý kết nối tạo kết nối OPC UA trong trang Kết nối.',
          'Trong dự án, duyệt các node của kết nối và chọn Tạo tag dự án cho giá trị cần dùng.',
          'Gắn tag vào tiện ích trong tab Liên kết biến.',
          'Khi chưa có thiết bị thật, chọn Bật dữ liệu mô phỏng để thử màn hình.',
        ],
      },
      {
        id: 'publishRun',
        title: 'Xuất bản và vận hành',
        description: 'Đưa thiết kế vào vận hành với dữ liệu thời gian thực.',
        steps: [
          'Chọn Xuất bản để chụp toàn bộ dự án thành một phiên bản mới.',
          'Chọn Khởi động để dự án bắt đầu nhận dữ liệu thời gian thực.',
          'Mở Runtime để vận hành phiên bản đã xuất bản mới nhất.',
          'Chỉnh sửa sau đó không ảnh hưởng Runtime cho đến lần xuất bản tiếp theo.',
        ],
      },
    ],
    faq: [
      {
        id: 'gettingStarted',
        title: 'Bắt đầu',
        items: [
          {
            id: 'noAccess',
            question: 'Vì sao tôi không tạo được dự án hoặc không mở được trình thiết kế?',
            answer:
              'Tài khoản mới đăng ký có vai trò Khách, chưa có quyền tạo dự án hay truy cập trình thiết kế. Hãy liên hệ quản trị viên để được cấp vai trò phù hợp hoặc được thêm vào dự án.',
          },
          {
            id: 'projectPermissions',
            question: 'Quyền Xem, Chỉnh sửa và Quản trị trong dự án khác nhau thế nào?',
            answer:
              'Xem cho phép theo dõi dự án và giá trị tag. Chỉnh sửa cho phép sửa màn hình, tag, mã và bản dịch. Quản trị có thêm quyền đổi thông tin dự án, khởi động hoặc dừng, xuất bản, quản lý thành viên và xóa dự án.',
          },
          {
            id: 'preferences',
            question: 'Làm sao đổi ngôn ngữ hoặc bật chế độ tối?',
            answer:
              'Vào Cài đặt > Tiện ích để bật Chế độ tối và chọn Ngôn ngữ (Tiếng Việt, English, 中文). Lựa chọn được lưu trên trình duyệt đang dùng.',
          },
        ],
      },
      {
        id: 'designing',
        title: 'Thiết kế màn hình',
        items: [
          {
            id: 'autosave',
            question: 'Thiết kế có được lưu tự động không?',
            answer:
              'Có. Trình thiết kế tự lưu ngay sau khi bạn chỉnh sửa và hiển thị trạng thái Đang lưu…, Đã lưu hoặc Lưu thất bại. Nhấn Ctrl+S (⌘S trên macOS) để lưu ngay. Khi nhiều người cùng sửa một màn hình, lần lưu sau cùng được giữ lại.',
          },
          {
            id: 'undo',
            question: 'Tôi lỡ xóa một tiện ích, có khôi phục được không?',
            answer:
              'Nhấn Ctrl+Z (⌘Z) để hoàn tác, Ctrl+Shift+Z hoặc Ctrl+Y để làm lại. Lịch sử hoàn tác chỉ tồn tại trong lần mở trình thiết kế hiện tại và mất khi tải lại trang.',
          },
          {
            id: 'popup',
            question: 'Làm sao tạo cửa sổ popup?',
            answer:
              'Kéo tiện ích Popup từ nhóm Layout vào màn hình, sau đó thêm Popup Button và chọn popup cần mở. Popup ẩn mặc định và chỉ hiện khi người vận hành bấm nút.',
          },
          {
            id: 'agent',
            question: 'Trợ lý Thiết kế AI hoạt động thế nào?',
            answer:
              'Mô tả màn hình bạn muốn; Trợ lý trao đổi để thống nhất kế hoạch và bố cục rồi tạo đề xuất để bạn xem trước. Thay đổi chỉ được áp dụng khi bạn đồng ý. Có thể đính kèm tối đa 3 ảnh tham khảo (PNG, JPEG hoặc WebP, tối đa 10 MB) nếu model hỗ trợ ảnh.',
          },
          {
            id: 'images',
            question: 'Tôi có thể dùng ảnh của mình trên màn hình không?',
            answer:
              'Có. Tiện ích ảnh và ảnh nền màn hình nhận tệp JPEG, PNG hoặc WebP tối đa 5 MB. Ảnh tải lên được lưu trên máy chủ và ai có đường dẫn ảnh đều xem được, vì vậy đừng tải lên ảnh chứa thông tin nhạy cảm.',
          },
        ],
      },
      {
        id: 'data',
        title: 'Dữ liệu và kết nối',
        items: [
          {
            id: 'protocols',
            question: 'FINE Designer hỗ trợ những giao thức nào?',
            answer:
              'OPC UA, Modbus TCP và MQTT truyền dữ liệu thời gian thực: kiểm tra kết nối, khai báo tag, đọc và ghi giá trị. MQTT đọc từng topic (lấy được một trường trong payload JSON) và ghi bằng cách publish. Kết nối TCP/IP lưu được cấu hình nhưng chưa truyền dữ liệu.',
          },
          {
            id: 'connectionsVsTags',
            question: 'Kết nối và tag khác nhau thế nào?',
            answer:
              'Kết nối là địa chỉ máy chủ dữ liệu, dùng chung cho mọi dự án và do người có quyền quản lý kết nối tạo. Tag thuộc về từng dự án và được tạo từ node của một kết nối, tối đa 500 tag mỗi lần.',
          },
          {
            id: 'deleteConnection',
            question: 'Điều gì xảy ra khi xóa một kết nối?',
            answer:
              'Mọi tag tạo từ kết nối đó trong tất cả dự án, cùng các liên kết biến của tiện ích tới những tag này, bị xóa và không thể hoàn tác. Không thể xóa khi có dự án đang chạy dùng kết nối này.',
          },
          {
            id: 'previewData',
            question: 'Vì sao trình thiết kế và Xem trước không hiển thị giá trị trực tiếp?',
            answer:
              'Trình thiết kế và Xem trước chỉ đọc giá trị trực tiếp khi dự án đã dừng. Khi dự án đang chạy, dữ liệu trực tiếp dành cho Runtime.',
          },
        ],
      },
      {
        id: 'running',
        title: 'Xuất bản và Runtime',
        items: [
          {
            id: 'previewVsRuntime',
            question: 'Xem trước và Runtime khác nhau thế nào?',
            answer:
              'Xem trước hiển thị bản thiết kế đã lưu của một màn hình. Runtime hiển thị phiên bản đã xuất bản mới nhất của cả dự án, bắt đầu từ màn hình khởi động.',
          },
          {
            id: 'publishBlocked',
            question: 'Vì sao tôi không xuất bản được dự án?',
            answer:
              'Xuất bản cần quyền Quản trị (ADMIN) của dự án và dự án phải có màn hình khởi động, tức là có ít nhất một màn hình.',
          },
          {
            id: 'runtimeData',
            question: 'Vì sao Runtime không có dữ liệu?',
            answer:
              'Runtime chỉ nhận dữ liệu trực tiếp khi dự án đã được xuất bản và đang ở trạng thái ĐANG CHẠY. Hãy kiểm tra trạng thái dự án và kết nối của các tag.',
          },
          {
            id: 'versions',
            question: 'Phiên bản xuất bản được đánh số thế nào?',
            answer:
              'Mỗi lần xuất bản tạo một phiên bản mới (1.0.0, 1.0.1, …) và giữ lại các phiên bản trước. Runtime luôn dùng phiên bản mới nhất.',
          },
        ],
      },
      {
        id: 'account',
        title: 'Tài khoản và bảo mật',
        items: [
          {
            id: 'changePassword',
            question: 'Làm sao đổi mật khẩu?',
            answer:
              'Vào Hồ sơ cá nhân > Đổi mật khẩu. Sau khi đổi, mọi phiên đăng nhập của bạn kết thúc nên bạn cần đăng nhập lại trên các thiết bị.',
          },
          {
            id: 'forgotPassword',
            question: 'Tôi quên mật khẩu thì làm sao?',
            answer:
              'Hệ thống chưa có chức năng tự đặt lại mật khẩu. Hãy liên hệ quản trị viên để được đặt mật khẩu mới.',
          },
          {
            id: 'username',
            question: 'Tôi có đổi được tên đăng nhập hoặc vai trò không?',
            answer:
              'Bạn chỉ đổi được họ và tên trong Hồ sơ cá nhân. Tên đăng nhập là cố định, còn vai trò do quản trị viên phân công.',
          },
          {
            id: 'session',
            question: 'Phiên đăng nhập kéo dài bao lâu?',
            answer:
              'Phiên đăng nhập có hiệu lực tối đa 7 ngày kể từ lúc đăng nhập (mặc định, tùy cấu hình máy chủ). Chọn Đăng xuất trong Cài đặt để kết thúc phiên trên thiết bị đang dùng.',
          },
        ],
      },
    ],
    shortcuts: {
      save: 'Lưu ngay',
      undo: 'Hoàn tác',
      redo: 'Làm lại',
      copyPaste: 'Sao chép / dán tiện ích',
      duplicate: 'Nhân bản tiện ích đang chọn',
      selectAll: 'Chọn tất cả tiện ích',
      delete: 'Xóa tiện ích đang chọn',
      clearSelection: 'Bỏ chọn',
      nudge: 'Dịch chuyển 1 px',
      nudgeLarge: 'Dịch chuyển 10 px',
      zoom: 'Phóng to / thu nhỏ',
      zoomReset: 'Đặt lại mức thu phóng',
      zoomWheel: 'Thu phóng bằng con lăn chuột',
      leftSidebar: 'Ẩn/hiện thanh bên trái',
      rightSidebar: 'Ẩn/hiện thanh bên phải',
    },
  },
  en: {
    guides: [
      {
        id: 'firstProject',
        title: 'Create your first project',
        description: 'Set up a project and its screens to start designing.',
        steps: [
          'Open Projects and choose New Project. Your account needs permission to create projects.',
          'Enter a name and a system description, then choose Create Project. The project code is generated for you.',
          'Open the project in the designer. Its first screen is created for you and becomes the startup screen.',
          'Add more screens from the Screens tab in the left sidebar.',
        ],
      },
      {
        id: 'designScreen',
        title: 'Design a screen',
        description: 'Drag widgets, adjust their properties and bind data.',
        steps: [
          'Drag widgets from the Widget Library in the left sidebar onto the canvas.',
          'Select a widget to change its position, size, colors and content in the right sidebar.',
          'Open the Binding tab to link a widget property to a project tag.',
          'Changes are saved automatically. Choose Preview to check the screen.',
        ],
      },
      {
        id: 'connectData',
        title: 'Connect data',
        description: 'Bring values from an OPC UA server onto your screens.',
        steps: [
          'Someone allowed to manage connections creates an OPC UA connection on the Connections page.',
          'In the project, browse the nodes of the connection and choose Create project tag for each value you need.',
          'Bind the tags to widgets in the Binding tab.',
          'Without real equipment, choose Enable Simulator to try the screen.',
        ],
      },
      {
        id: 'publishRun',
        title: 'Publish and operate',
        description: 'Put your design into operation with real-time data.',
        steps: [
          'Choose Publish to capture the whole project as a new version.',
          'Choose Start so the project begins receiving real-time data.',
          'Open Runtime to operate the latest published version.',
          'Later edits do not affect Runtime until you publish again.',
        ],
      },
    ],
    faq: [
      {
        id: 'gettingStarted',
        title: 'Getting started',
        items: [
          {
            id: 'noAccess',
            question: 'Why can’t I create a project or open the designer?',
            answer:
              'New accounts get the Guest role, which cannot create projects or open the designer. Ask an administrator to give you a suitable role or to add you to a project.',
          },
          {
            id: 'projectPermissions',
            question: 'What is the difference between View, Edit and Admin on a project?',
            answer:
              'View lets you follow the project and its tag values. Edit lets you change screens, tags, code and translations. Admin can also change project details, start or stop it, publish, manage members and delete the project.',
          },
          {
            id: 'preferences',
            question: 'How do I change the language or turn on dark mode?',
            answer:
              'Go to Settings > Utilities to switch Dark mode and pick a Language (Tiếng Việt, English, 中文). Your choice is saved in the browser you are using.',
          },
        ],
      },
      {
        id: 'designing',
        title: 'Designing screens',
        items: [
          {
            id: 'autosave',
            question: 'Is my design saved automatically?',
            answer:
              'Yes. The designer saves right after you make a change and shows Saving…, Saved or Save Failed. Press Ctrl+S (⌘S on macOS) to save immediately. When several people edit the same screen, the last save wins.',
          },
          {
            id: 'undo',
            question: 'I deleted a widget by mistake. Can I get it back?',
            answer:
              'Press Ctrl+Z (⌘Z) to undo, and Ctrl+Shift+Z or Ctrl+Y to redo. Undo history only lasts while the designer stays open and is lost when you reload the page.',
          },
          {
            id: 'popup',
            question: 'How do I create a popup window?',
            answer:
              'Drag a Popup widget from the Layout group onto the screen, then add a Popup Button and choose the popup it opens. Popups are hidden by default and only appear when an operator presses the button.',
          },
          {
            id: 'agent',
            question: 'How does the AI Design Assistant work?',
            answer:
              'Describe the screen you want. The assistant discusses the plan and layout with you, then creates a proposal for you to preview. Nothing changes until you accept it. You can attach up to 3 reference images (PNG, JPEG or WebP, up to 10 MB) when the model supports images.',
          },
          {
            id: 'images',
            question: 'Can I use my own images on a screen?',
            answer:
              'Yes. Image widgets and screen backgrounds accept JPEG, PNG or WebP files up to 5 MB. Uploaded images are stored on the server and anyone with the image link can view them, so do not upload images that contain sensitive information.',
          },
        ],
      },
      {
        id: 'data',
        title: 'Data and connections',
        items: [
          {
            id: 'protocols',
            question: 'Which protocols does FINE Designer support?',
            answer:
              'OPC UA, Modbus TCP and MQTT deliver real-time data: test the connection, declare tags, read and write values. MQTT reads one topic per tag (optionally one field of a JSON payload) and writes by publishing. TCP/IP connections can be saved but do not deliver data yet.',
          },
          {
            id: 'connectionsVsTags',
            question: 'What is the difference between a connection and a tag?',
            answer:
              'A connection is the address of a data server. It is shared by every project and created by someone allowed to manage connections. A tag belongs to one project and is created from a node of a connection, up to 500 tags at a time.',
          },
          {
            id: 'deleteConnection',
            question: 'What happens when I delete a connection?',
            answer:
              'Every tag created from it in every project, together with the widget bindings to those tags, is deleted and cannot be restored. A connection cannot be deleted while a running project uses it.',
          },
          {
            id: 'previewData',
            question: 'Why don’t the designer and Preview show live values?',
            answer:
              'The designer and Preview only read live values while the project is stopped. While the project is running, live data goes to Runtime.',
          },
        ],
      },
      {
        id: 'running',
        title: 'Publishing and Runtime',
        items: [
          {
            id: 'previewVsRuntime',
            question: 'What is the difference between Preview and Runtime?',
            answer:
              'Preview shows the saved design of one screen. Runtime shows the latest published version of the whole project, starting from the startup screen.',
          },
          {
            id: 'publishBlocked',
            question: 'Why can’t I publish the project?',
            answer:
              'Publishing needs the Admin (ADMIN) permission on the project, and the project needs a startup screen, which means at least one screen.',
          },
          {
            id: 'runtimeData',
            question: 'Why does Runtime show no data?',
            answer:
              'Runtime only receives live data when the project has been published and is RUNNING. Check the project status and the connections of its tags.',
          },
          {
            id: 'versions',
            question: 'How are published versions numbered?',
            answer:
              'Each publish creates a new version (1.0.0, 1.0.1, …) and keeps the earlier ones. Runtime always uses the latest version.',
          },
        ],
      },
      {
        id: 'account',
        title: 'Account and security',
        items: [
          {
            id: 'changePassword',
            question: 'How do I change my password?',
            answer:
              'Go to User Profile > Change Password. Afterwards all your sessions end, so you need to sign in again on your devices.',
          },
          {
            id: 'forgotPassword',
            question: 'What if I forget my password?',
            answer: 'There is no self-service password reset yet. Ask an administrator to set a new password for you.',
          },
          {
            id: 'username',
            question: 'Can I change my username or role?',
            answer:
              'You can only change your full name in User Profile. The username is fixed, and roles are assigned by an administrator.',
          },
          {
            id: 'session',
            question: 'How long does a sign-in last?',
            answer:
              'A session lasts at most 7 days from sign-in (the default; the server can change it). Choose Logout in Settings to end the session on the device you are using.',
          },
        ],
      },
    ],
    shortcuts: {
      save: 'Save now',
      undo: 'Undo',
      redo: 'Redo',
      copyPaste: 'Copy / paste widgets',
      duplicate: 'Duplicate the selected widgets',
      selectAll: 'Select all widgets',
      delete: 'Delete the selected widgets',
      clearSelection: 'Clear the selection',
      nudge: 'Move by 1 px',
      nudgeLarge: 'Move by 10 px',
      zoom: 'Zoom in / out',
      zoomReset: 'Reset zoom',
      zoomWheel: 'Zoom with the mouse wheel',
      leftSidebar: 'Show or hide the left sidebar',
      rightSidebar: 'Show or hide the right sidebar',
    },
  },
  zh: {
    guides: [
      {
        id: 'firstProject',
        title: '创建第一个项目',
        description: '建立项目和画面，开始设计。',
        steps: [
          '打开项目页面并选择“新建项目”。账号需要具有创建项目的权限。',
          '输入名称和系统描述，然后选择“创建项目”。项目编号会自动生成。',
          '在设计器中打开项目。系统会自动创建第一个画面，并将其设为启动画面。',
          '在左侧栏的“画面”标签页中添加更多画面。',
        ],
      },
      {
        id: 'designScreen',
        title: '设计画面',
        description: '拖放控件、调整属性并绑定数据。',
        steps: [
          '从左侧栏的控件库将控件拖到画布上。',
          '选中控件后，在右侧栏调整位置、尺寸、颜色和内容。',
          '打开“变量绑定”标签页，将控件属性绑定到项目标签。',
          '更改会自动保存。选择“预览”检查画面。',
        ],
      },
      {
        id: 'connectData',
        title: '连接数据',
        description: '将 OPC UA 服务器的数据显示到画面上。',
        steps: [
          '具有连接管理权限的用户在“连接”页面创建 OPC UA 连接。',
          '在项目中浏览连接的节点，为需要的数值选择“创建项目标签”。',
          '在“变量绑定”标签页中将标签绑定到控件。',
          '没有真实设备时，选择“启用模拟数据”来测试画面。',
        ],
      },
      {
        id: 'publishRun',
        title: '发布与运行',
        description: '让设计投入运行并显示实时数据。',
        steps: [
          '选择“发布”，将整个项目保存为一个新版本。',
          '选择“启动”，项目开始接收实时数据。',
          '打开“运行时”，运行最新发布的版本。',
          '之后的修改不会影响运行时，直到下一次发布。',
        ],
      },
    ],
    faq: [
      {
        id: 'gettingStarted',
        title: '入门',
        items: [
          {
            id: 'noAccess',
            question: '为什么我无法创建项目或打开设计器？',
            answer:
              '新注册的账号角色为“访客”，没有创建项目或访问设计器的权限。请联系管理员为您分配合适的角色，或将您添加到项目中。',
          },
          {
            id: 'projectPermissions',
            question: '项目中的查看、编辑和管理权限有什么区别？',
            answer:
              '“查看”可以查看项目和标签数值。“编辑”可以修改画面、标签、代码和翻译。“管理”还可以修改项目信息、启动或停止项目、发布、管理成员以及删除项目。',
          },
          {
            id: 'preferences',
            question: '如何切换语言或开启深色模式？',
            answer:
              '进入“设置 > 实用工具”，开启“深色模式”并选择“语言”（Tiếng Việt、English、中文）。设置保存在当前使用的浏览器中。',
          },
        ],
      },
      {
        id: 'designing',
        title: '画面设计',
        items: [
          {
            id: 'autosave',
            question: '设计会自动保存吗？',
            answer:
              '会。设计器在您修改后立即自动保存，并显示“保存中…”“已保存”或“保存失败”等状态。按 Ctrl+S（macOS 上为 ⌘S）可立即保存。多人同时编辑同一画面时，以最后一次保存为准。',
          },
          {
            id: 'undo',
            question: '误删了控件，可以恢复吗？',
            answer:
              '按 Ctrl+Z（⌘Z）撤销，按 Ctrl+Shift+Z 或 Ctrl+Y 重做。撤销记录只在本次打开设计器期间有效，刷新页面后会丢失。',
          },
          {
            id: 'popup',
            question: '如何创建弹窗？',
            answer:
              '将 Layout 分组中的 Popup 控件拖到画面上，再添加 Popup Button 并选择要打开的弹窗。弹窗默认隐藏，只有操作员点击按钮时才会显示。',
          },
          {
            id: 'agent',
            question: 'AI 设计助手如何工作？',
            answer:
              '描述您想要的画面后，助手会先与您讨论方案和布局，再生成供您预览的设计建议。只有在您确认后才会应用更改。如果模型支持图片，您最多可以附加 3 张参考图片（PNG、JPEG 或 WebP，最大 10 MB）。',
          },
          {
            id: 'images',
            question: '可以在画面中使用自己的图片吗？',
            answer:
              '可以。图片控件和画面背景支持不超过 5 MB 的 JPEG、PNG 或 WebP 文件。上传的图片保存在服务器上，任何拥有图片链接的人都可以查看，因此请不要上传包含敏感信息的图片。',
          },
        ],
      },
      {
        id: 'data',
        title: '数据与连接',
        items: [
          {
            id: 'protocols',
            question: 'FINE Designer 支持哪些协议？',
            answer:
              'OPC UA、Modbus TCP 和 MQTT 可传输实时数据：测试连接、声明标签、读取和写入数值。MQTT 每个标签读取一个主题（可读取 JSON 负载中的一个字段），写入时发布消息。TCP/IP 连接可以保存配置，但暂时不会传输数据。',
          },
          {
            id: 'connectionsVsTags',
            question: '连接和标签有什么区别？',
            answer:
              '连接是数据服务器的地址，由所有项目共享，并由具有连接管理权限的用户创建。标签属于单个项目，从连接的节点创建，每次最多 500 个。',
          },
          {
            id: 'deleteConnection',
            question: '删除连接会发生什么？',
            answer:
              '所有项目中由该连接创建的标签，以及控件与这些标签的绑定都会被删除，且无法恢复。若有正在运行的项目使用该连接，则无法删除。',
          },
          {
            id: 'previewData',
            question: '为什么设计器和预览不显示实时数值？',
            answer: '只有项目处于停止状态时，设计器和预览才会读取实时数值。项目运行时，实时数据提供给运行时使用。',
          },
        ],
      },
      {
        id: 'running',
        title: '发布与运行时',
        items: [
          {
            id: 'previewVsRuntime',
            question: '预览和运行时有什么区别？',
            answer: '预览显示单个画面已保存的设计。运行时显示整个项目最新发布的版本，并从启动画面开始。',
          },
          {
            id: 'publishBlocked',
            question: '为什么无法发布项目？',
            answer: '发布需要项目的“管理 (ADMIN)”权限，并且项目必须有启动画面，即至少包含一个画面。',
          },
          {
            id: 'runtimeData',
            question: '为什么运行时没有数据？',
            answer: '只有项目已发布且处于“运行中”状态时，运行时才会接收实时数据。请检查项目状态以及标签所用的连接。',
          },
          {
            id: 'versions',
            question: '发布的版本如何编号？',
            answer: '每次发布都会创建一个新版本（1.0.0、1.0.1……），并保留之前的版本。运行时始终使用最新版本。',
          },
        ],
      },
      {
        id: 'account',
        title: '账号与安全',
        items: [
          {
            id: 'changePassword',
            question: '如何修改密码？',
            answer: '进入“个人资料 > 修改密码”。修改后，您的所有登录会话都会结束，需要在各设备上重新登录。',
          },
          {
            id: 'forgotPassword',
            question: '忘记密码怎么办？',
            answer: '系统暂不支持自助重置密码。请联系管理员为您设置新密码。',
          },
          {
            id: 'username',
            question: '可以修改用户名或角色吗？',
            answer: '您只能在“个人资料”中修改姓名。用户名不可更改，角色由管理员分配。',
          },
          {
            id: 'session',
            question: '登录状态会保持多久？',
            answer:
              '登录会话自登录起最长有效 7 天（默认值，可由服务器配置）。在“设置”中选择“登出”可结束当前设备上的会话。',
          },
        ],
      },
    ],
    shortcuts: {
      save: '立即保存',
      undo: '撤销',
      redo: '重做',
      copyPaste: '复制 / 粘贴控件',
      duplicate: '创建选中控件的副本',
      selectAll: '选择全部控件',
      delete: '删除选中的控件',
      clearSelection: '取消选择',
      nudge: '移动 1 px',
      nudgeLarge: '移动 10 px',
      zoom: '放大 / 缩小',
      zoomReset: '重置缩放',
      zoomWheel: '使用鼠标滚轮缩放',
      leftSidebar: '显示或隐藏左侧栏',
      rightSidebar: '显示或隐藏右侧栏',
    },
  },
}
