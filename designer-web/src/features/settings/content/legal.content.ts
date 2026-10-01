import type { LegalDocumentContent, LegalDocumentKey } from '../types/support-content.types'
import type { LocalizedContent } from '../utils/localized-content'

/*
 * Template documents that describe how this codebase handles accounts and data
 * (see designer-server: auth, sessions, uploads, AI gateway). They are not legal
 * advice: have them reviewed and adapted by the operating organization before use.
 */

/** Shown as "Last updated" on both documents. Month is zero-based. */
export const LEGAL_LAST_UPDATED = new Date(2026, 9, 1)

const TERMS: LocalizedContent<LegalDocumentContent> = {
  vi: {
    intro:
      'Điều khoản này áp dụng khi bạn sử dụng FINE Designer, ứng dụng thiết kế và vận hành màn hình giám sát SCADA/HMI do tổ chức của bạn triển khai. Khi đăng nhập hoặc sử dụng ứng dụng, bạn đồng ý với các điều khoản dưới đây.',
    sections: [
      {
        id: 'scope',
        title: '1. Phạm vi dịch vụ',
        paragraphs: [
          'FINE Designer cho phép thiết kế màn hình, liên kết dữ liệu từ thiết bị công nghiệp, xuất bản và vận hành các màn hình đó trên trình duyệt. Hệ thống do đơn vị triển khai (tổ chức của bạn hoặc đối tác được ủy quyền, gọi chung là đơn vị vận hành) quản lý.',
        ],
      },
      {
        id: 'accounts',
        title: '2. Tài khoản và quyền truy cập',
        paragraphs: ['Quyền truy cập được cấp theo vai trò và theo từng dự án. Khi sử dụng tài khoản, bạn cam kết:'],
        items: [
          'Giữ bí mật mật khẩu và chịu trách nhiệm với mọi hoạt động dưới tài khoản của mình.',
          'Không chia sẻ tài khoản và không sử dụng tài khoản của người khác.',
          'Báo ngay cho quản trị viên khi nghi ngờ tài khoản bị truy cập trái phép.',
          'Chấp nhận việc quản trị viên thay đổi vai trò, tạm khóa hoặc xóa tài khoản theo quy định của tổ chức.',
        ],
      },
      {
        id: 'acceptableUse',
        title: '3. Sử dụng đúng mục đích',
        paragraphs: ['Bạn không được:'],
        items: [
          'Tìm cách vượt qua cơ chế xác thực, phân quyền hoặc giới hạn của hệ thống.',
          'Tải lên nội dung vi phạm pháp luật, mã độc hoặc nội dung bạn không có quyền sử dụng.',
          'Gây quá tải hệ thống hoặc làm gián đoạn kết nối tới thiết bị và máy chủ dữ liệu.',
          'Dùng ứng dụng để giám sát hoặc điều khiển thiết bị khi chưa được đơn vị vận hành cho phép.',
        ],
      },
      {
        id: 'safety',
        title: '4. An toàn vận hành',
        paragraphs: [
          'Màn hình HMI hiển thị và tương tác với dữ liệu từ thiết bị thực. Hãy kiểm tra kỹ thiết kế, liên kết dữ liệu và quyền thao tác trước khi xuất bản hoặc khởi động dự án.',
          'FINE Designer không thay thế hệ thống an toàn, khóa liên động hay quy trình vận hành của nhà máy. Quyết định vận hành vẫn thuộc trách nhiệm của người vận hành và đơn vị quản lý thiết bị.',
        ],
      },
      {
        id: 'content',
        title: '5. Nội dung và dữ liệu dự án',
        paragraphs: [
          'Dự án, màn hình, tag, mã và hình ảnh bạn tạo thuộc về tổ chức của bạn theo chính sách nội bộ. Đơn vị vận hành lưu trữ và xử lý chúng để cung cấp dịch vụ.',
          'Bạn bảo đảm có quyền sử dụng hình ảnh, tài liệu và mã nguồn tải lên. Hình ảnh tải lên có thể được truy cập qua đường dẫn trực tiếp mà không cần đăng nhập.',
        ],
      },
      {
        id: 'ai',
        title: '6. Trợ lý Thiết kế AI',
        paragraphs: [
          'Khi bạn dùng Trợ lý Thiết kế AI hoặc dịch bằng AI, yêu cầu, ảnh tham khảo và dữ liệu thiết kế liên quan được gửi tới cổng AI do đơn vị vận hành cấu hình.',
          'Đề xuất do AI tạo có thể chưa chính xác. Hãy xem lại trước khi áp dụng; bạn chịu trách nhiệm với thay đổi mình đã áp dụng.',
        ],
      },
      {
        id: 'availability',
        title: '7. Tính sẵn sàng và thay đổi',
        paragraphs: [
          'Đơn vị vận hành nỗ lực duy trì hệ thống ổn định nhưng không bảo đảm dịch vụ liên tục, không có lỗi. Hệ thống có thể tạm dừng để bảo trì, nâng cấp hoặc khắc phục sự cố.',
          'Tính năng có thể được thay đổi, bổ sung hoặc ngừng cung cấp ở các phiên bản sau.',
        ],
      },
      {
        id: 'liability',
        title: '8. Giới hạn trách nhiệm',
        paragraphs: [
          'Trong phạm vi pháp luật cho phép, ứng dụng được cung cấp theo hiện trạng. Đơn vị vận hành không chịu trách nhiệm với thiệt hại gián tiếp phát sinh từ việc sử dụng sai mục đích, cấu hình sai hoặc gián đoạn kết nối tới thiết bị.',
        ],
      },
      {
        id: 'termination',
        title: '9. Tạm ngưng và chấm dứt',
        paragraphs: [
          'Quyền truy cập có thể bị tạm ngưng hoặc chấm dứt khi bạn vi phạm điều khoản, khi không còn nhu cầu công việc hoặc theo yêu cầu của tổ chức.',
        ],
      },
      {
        id: 'changes',
        title: '10. Thay đổi điều khoản và liên hệ',
        paragraphs: [
          'Điều khoản có thể được cập nhật; ngày cập nhật lần cuối hiển thị ở đầu trang. Tiếp tục sử dụng ứng dụng sau khi cập nhật nghĩa là bạn chấp nhận nội dung mới.',
          'Nếu có câu hỏi, hãy gửi phản hồi trong Cài đặt > Hỗ trợ hoặc liên hệ quản trị viên hệ thống.',
        ],
      },
    ],
  },
  en: {
    intro:
      'These terms apply when you use FINE Designer, the application for designing and operating SCADA/HMI monitoring screens that your organization has deployed. By signing in or using the application, you agree to the terms below.',
    sections: [
      {
        id: 'scope',
        title: '1. The service',
        paragraphs: [
          'FINE Designer lets you design screens, bind data from industrial equipment, and publish and operate those screens in a browser. The system is managed by the organization that deployed it (your organization or an authorized partner, the operator).',
        ],
      },
      {
        id: 'accounts',
        title: '2. Accounts and access',
        paragraphs: ['Access is granted by role and by project. When you use an account, you agree to:'],
        items: [
          'Keep your password secret and take responsibility for all activity under your account.',
          'Not share your account or use somebody else’s account.',
          'Tell an administrator right away if you suspect unauthorized access.',
          'Accept that administrators may change your role, suspend or delete your account under your organization’s rules.',
        ],
      },
      {
        id: 'acceptableUse',
        title: '3. Acceptable use',
        paragraphs: ['You must not:'],
        items: [
          'Try to bypass authentication, permissions or limits of the system.',
          'Upload unlawful content, malware or content you have no right to use.',
          'Overload the system or disrupt connections to equipment and data servers.',
          'Monitor or control equipment through the application without the operator’s permission.',
        ],
      },
      {
        id: 'safety',
        title: '4. Operational safety',
        paragraphs: [
          'HMI screens show and interact with data from real equipment. Check designs, data bindings and control permissions carefully before you publish or start a project.',
          'FINE Designer does not replace safety systems, interlocks or plant operating procedures. Operating decisions remain the responsibility of operators and of the organization that manages the equipment.',
        ],
      },
      {
        id: 'content',
        title: '5. Project content and data',
        paragraphs: [
          'Projects, screens, tags, code and images you create belong to your organization under its internal policies. The operator stores and processes them to provide the service.',
          'You confirm that you have the right to use the images, documents and code you upload. Uploaded images can be reached through their direct link without signing in.',
        ],
      },
      {
        id: 'ai',
        title: '6. AI Design Assistant',
        paragraphs: [
          'When you use the AI Design Assistant or AI translation, your request, reference images and the related design data are sent to the AI gateway configured by the operator.',
          'AI proposals can be wrong. Review them before applying; you are responsible for the changes you apply.',
        ],
      },
      {
        id: 'availability',
        title: '7. Availability and changes',
        paragraphs: [
          'The operator aims to keep the system stable but does not guarantee uninterrupted or error-free service. The system may pause for maintenance, upgrades or incident handling.',
          'Features may change, be added or be withdrawn in later versions.',
        ],
      },
      {
        id: 'liability',
        title: '8. Limitation of liability',
        paragraphs: [
          'To the extent permitted by law, the application is provided as is. The operator is not liable for indirect damage caused by misuse, misconfiguration or interrupted connections to equipment.',
        ],
      },
      {
        id: 'termination',
        title: '9. Suspension and termination',
        paragraphs: [
          'Access may be suspended or ended when you breach these terms, when you no longer need it for your work, or at your organization’s request.',
        ],
      },
      {
        id: 'changes',
        title: '10. Changes and contact',
        paragraphs: [
          'These terms may be updated; the last update date is shown at the top of the page. Continuing to use the application after an update means you accept the new terms.',
          'For questions, send feedback from Settings > Support or contact your system administrator.',
        ],
      },
    ],
  },
  zh: {
    intro:
      '本条款适用于您使用 FINE Designer 的情形。FINE Designer 是由您所在组织部署、用于设计和运行 SCADA/HMI 监控画面的应用程序。登录或使用本应用即表示您同意以下条款。',
    sections: [
      {
        id: 'scope',
        title: '1. 服务范围',
        paragraphs: [
          'FINE Designer 用于设计画面、绑定工业设备数据，并在浏览器中发布和运行这些画面。系统由部署方（您所在的组织或其授权合作方，统称“运营方”）管理。',
        ],
      },
      {
        id: 'accounts',
        title: '2. 账号与访问权限',
        paragraphs: ['访问权限按角色和项目分配。使用账号时，您承诺：'],
        items: [
          '妥善保管密码，并对账号下的所有活动负责。',
          '不共享账号，也不使用他人的账号。',
          '如怀疑账号遭到未授权访问，立即通知管理员。',
          '接受管理员根据组织规定更改您的角色、暂停或删除您的账号。',
        ],
      },
      {
        id: 'acceptableUse',
        title: '3. 合理使用',
        paragraphs: ['您不得：'],
        items: [
          '试图绕过系统的身份验证、权限控制或使用限制。',
          '上传违法内容、恶意代码或您无权使用的内容。',
          '使系统过载，或干扰与设备和数据服务器的连接。',
          '未经运营方许可，通过本应用监控或控制设备。',
        ],
      },
      {
        id: 'safety',
        title: '4. 运行安全',
        paragraphs: [
          'HMI 画面会显示真实设备的数据并与之交互。在发布或启动项目前，请仔细检查设计、数据绑定和操作权限。',
          'FINE Designer 不能替代工厂的安全系统、联锁装置或操作规程。运行决策仍由操作人员和设备管理方负责。',
        ],
      },
      {
        id: 'content',
        title: '5. 项目内容与数据',
        paragraphs: [
          '您创建的项目、画面、标签、代码和图片按照组织内部政策归您所在的组织所有。运营方为提供服务而存储和处理这些内容。',
          '您保证有权使用所上传的图片、文档和代码。上传的图片可通过直接链接访问，无需登录。',
        ],
      },
      {
        id: 'ai',
        title: '6. AI 设计助手',
        paragraphs: [
          '使用 AI 设计助手或 AI 翻译时，您的请求、参考图片和相关设计数据会发送到运营方配置的 AI 网关。',
          'AI 生成的建议可能不准确。请在应用前仔细检查；您需对自己应用的更改负责。',
        ],
      },
      {
        id: 'availability',
        title: '7. 可用性与变更',
        paragraphs: [
          '运营方会尽力保持系统稳定，但不保证服务不中断或没有错误。系统可能因维护、升级或故障处理而暂停。',
          '功能可能会在后续版本中变更、增加或停止提供。',
        ],
      },
      {
        id: 'liability',
        title: '8. 责任限制',
        paragraphs: [
          '在法律允许的范围内，本应用按现状提供。对于因误用、配置错误或与设备连接中断而造成的间接损失，运营方不承担责任。',
        ],
      },
      {
        id: 'termination',
        title: '9. 暂停与终止',
        paragraphs: ['如您违反本条款、工作上不再需要，或应组织要求，您的访问权限可能会被暂停或终止。'],
      },
      {
        id: 'changes',
        title: '10. 条款变更与联系方式',
        paragraphs: [
          '本条款可能会更新，最后更新日期显示在页面顶部。更新后继续使用本应用即表示您接受新的条款。',
          '如有疑问，请在“设置 > 支持”中发送反馈，或联系系统管理员。',
        ],
      },
    ],
  },
}

const PRIVACY: LocalizedContent<LegalDocumentContent> = {
  vi: {
    intro:
      'Chính sách này mô tả dữ liệu FINE Designer thu thập khi bạn sử dụng ứng dụng, mục đích sử dụng và cách dữ liệu được bảo vệ. Hệ thống do tổ chức của bạn triển khai; đơn vị vận hành chịu trách nhiệm quản lý dữ liệu trên máy chủ của mình.',
    sections: [
      {
        id: 'collected',
        title: '1. Dữ liệu được thu thập',
        paragraphs: ['Ứng dụng lưu các loại dữ liệu sau:'],
        items: [
          'Thông tin tài khoản: tên đăng nhập, họ và tên, vai trò, trạng thái, thời điểm tạo và cập nhật. Ứng dụng không thu thập email hay số điện thoại.',
          'Phiên đăng nhập: thời điểm đăng nhập, thời hạn phiên, địa chỉ IP và chuỗi nhận dạng trình duyệt (User-Agent).',
          'Nội dung dự án: dự án, màn hình, tiện ích, tag, liên kết dữ liệu, mã, bản dịch, phiên bản xuất bản và hình ảnh tải lên.',
          'Cấu hình kết nối tới máy chủ dữ liệu (ví dụ địa chỉ OPC UA) và giá trị đọc được từ thiết bị.',
        ],
      },
      {
        id: 'purposes',
        title: '2. Mục đích sử dụng',
        paragraphs: ['Dữ liệu được dùng để:'],
        items: [
          'Xác thực, duy trì phiên đăng nhập và phân quyền truy cập.',
          'Lưu trữ, hiển thị và vận hành dự án, màn hình bạn thiết kế.',
          'Bảo vệ hệ thống, ví dụ giới hạn số lần đăng nhập và thu hồi phiên bị dùng sai.',
          'Hỗ trợ kỹ thuật khi bạn chủ động gửi phản hồi kèm thông tin thiết bị.',
        ],
      },
      {
        id: 'passwords',
        title: '3. Mật khẩu và phiên đăng nhập',
        paragraphs: [
          'Mật khẩu được lưu dưới dạng băm bcrypt nên không ai đọc được mật khẩu gốc. Mã làm mới phiên được lưu dưới dạng băm SHA-256 và thay mới sau mỗi lần sử dụng; nếu một mã cũ bị dùng lại, cả phiên sẽ bị thu hồi.',
          'Mã truy cập chỉ nằm trong bộ nhớ của trang và hết hạn sau thời gian ngắn (mặc định 15 phút). Đổi mật khẩu sẽ kết thúc mọi phiên đăng nhập của bạn.',
        ],
      },
      {
        id: 'cookies',
        title: '4. Cookie và bộ nhớ trình duyệt',
        paragraphs: [
          'Ứng dụng chỉ dùng cookie và bộ nhớ trình duyệt cần thiết để hoạt động, không dùng cookie quảng cáo hay theo dõi:',
        ],
        items: [
          'Cookie phiên (mặc định fine_refresh_token): HttpOnly, chỉ gửi tới /api/auth và giữ phiên đăng nhập tối đa 7 ngày theo mặc định.',
          'localStorage: giao diện sáng hoặc tối, ngôn ngữ giao diện, ngôn ngữ Runtime của từng dự án và một mã ngẫu nhiên của trình duyệt dùng để hiển thị ai đang mở dự án.',
        ],
      },
      {
        id: 'sharing',
        title: '5. Chia sẻ dữ liệu',
        paragraphs: ['Dữ liệu không được bán hoặc dùng cho quảng cáo. Dữ liệu chỉ được chia sẻ khi:'],
        items: [
          'Bạn mở trình thiết kế: thành viên khác của cùng dự án thấy tên hiển thị và tên đăng nhập của bạn, cùng các thay đổi bạn lưu.',
          'Bạn dùng Trợ lý Thiết kế AI hoặc dịch bằng AI: yêu cầu, ảnh tham khảo, dữ liệu thiết kế màn hình, danh sách tag của dự án (tên, địa chỉ, kiểu dữ liệu) và nội dung cần dịch được gửi tới cổng AI do đơn vị vận hành cấu hình. Thông tin tài khoản và mật khẩu không được gửi.',
          'Trình duyệt tải phông chữ từ Google Fonts, nên địa chỉ IP và User-Agent của bạn được gửi tới Google khi tải phông.',
          'Pháp luật yêu cầu hoặc có yêu cầu hợp lệ từ cơ quan có thẩm quyền.',
        ],
      },
      {
        id: 'device',
        title: '6. Thông tin thiết bị',
        paragraphs: [
          'Trang Thông tin thiết bị chỉ đọc dữ liệu do trình duyệt cung cấp (hệ điều hành, trình duyệt, màn hình, mạng) và hiển thị ngay trên máy của bạn. Thông tin này chỉ rời khỏi thiết bị khi bạn chủ động sao chép hoặc đính kèm vào phản hồi.',
        ],
      },
      {
        id: 'retention',
        title: '7. Lưu trữ và xóa dữ liệu',
        paragraphs: [
          'Dữ liệu tài khoản và dự án được lưu trong thời gian tài khoản và dự án còn tồn tại. Lịch sử phiên đăng nhập, gồm địa chỉ IP và User-Agent, được giữ cho đến khi tài khoản bị xóa.',
          'Hiện bạn chưa thể tự xóa tài khoản; hãy liên hệ quản trị viên. Khi tài khoản bị xóa, các phiên đăng nhập và tư cách thành viên dự án của bạn cũng bị xóa. Khi dự án bị xóa, màn hình, tag, mã, bản dịch và các phiên bản xuất bản của dự án cũng bị xóa.',
        ],
      },
      {
        id: 'security',
        title: '8. Bảo mật',
        paragraphs: [
          'Hệ thống áp dụng băm mật khẩu, phân quyền theo vai trò và dự án, giới hạn tần suất đăng nhập và cookie HttpOnly. Đơn vị vận hành nên triển khai ứng dụng qua HTTPS và giới hạn truy cập mạng phù hợp với môi trường công nghiệp.',
          'Hình ảnh tải lên được phục vụ qua đường dẫn công khai, vì vậy đừng tải lên hình ảnh chứa thông tin nhạy cảm.',
        ],
      },
      {
        id: 'rights',
        title: '9. Quyền của bạn',
        paragraphs: ['Bạn có thể:'],
        items: [
          'Xem và cập nhật họ và tên trong Hồ sơ cá nhân.',
          'Đổi mật khẩu và đăng xuất bất cứ lúc nào.',
          'Yêu cầu quản trị viên cung cấp, chỉnh sửa hoặc xóa dữ liệu cá nhân theo quy định pháp luật và quy trình của tổ chức.',
        ],
      },
      {
        id: 'contact',
        title: '10. Cập nhật chính sách và liên hệ',
        paragraphs: [
          'Chính sách có thể được cập nhật khi ứng dụng thay đổi; ngày cập nhật lần cuối hiển thị ở đầu trang.',
          'Mọi câu hỏi về dữ liệu cá nhân, hãy gửi phản hồi trong Cài đặt > Hỗ trợ hoặc liên hệ quản trị viên hệ thống.',
        ],
      },
    ],
  },
  en: {
    intro:
      'This policy describes the data FINE Designer collects when you use the application, why it is used and how it is protected. The system is deployed by your organization; the operator is responsible for the data on its servers.',
    sections: [
      {
        id: 'collected',
        title: '1. Data we collect',
        paragraphs: ['The application stores:'],
        items: [
          'Account details: username, full name, role, status, and creation and update times. The application does not collect email addresses or phone numbers.',
          'Sign-in sessions: sign-in time, session expiry, IP address and the browser identification string (User-Agent).',
          'Project content: projects, screens, widgets, tags, data bindings, code, translations, published versions and uploaded images.',
          'Connection settings for data servers (for example OPC UA addresses) and the values read from equipment.',
        ],
      },
      {
        id: 'purposes',
        title: '2. How we use it',
        paragraphs: ['The data is used to:'],
        items: [
          'Authenticate you, keep you signed in and enforce permissions.',
          'Store, display and run the projects and screens you design.',
          'Protect the system, for example by limiting sign-in attempts and revoking misused sessions.',
          'Provide technical support when you choose to send feedback with device information.',
        ],
      },
      {
        id: 'passwords',
        title: '3. Passwords and sessions',
        paragraphs: [
          'Passwords are stored as bcrypt hashes, so nobody can read the original password. Session refresh tokens are stored as SHA-256 hashes and replaced after every use; if an old token is reused, the whole session is revoked.',
          'Access tokens only live in the page memory and expire quickly (15 minutes by default). Changing your password ends all of your sessions.',
        ],
      },
      {
        id: 'cookies',
        title: '4. Cookies and browser storage',
        paragraphs: [
          'The application only uses the cookies and browser storage it needs to work. It uses no advertising or tracking cookies:',
        ],
        items: [
          'Session cookie (fine_refresh_token by default): HttpOnly, only sent to /api/auth, keeps you signed in for up to 7 days by default.',
          'localStorage: light or dark theme, interface language, the Runtime language of each project, and a random browser ID used to show who has a project open.',
        ],
      },
      {
        id: 'sharing',
        title: '5. Sharing',
        paragraphs: ['Your data is not sold or used for advertising. It is only shared when:'],
        items: [
          'You open the designer: other members of the same project see your display name and username, and the changes you save.',
          'You use the AI Design Assistant or AI translation: your request, reference images, the screen design, the project’s tag list (names, addresses, data types) and the text to translate are sent to the AI gateway configured by the operator. Account details and passwords are not sent.',
          'Your browser loads fonts from Google Fonts, which sends your IP address and User-Agent to Google.',
          'The law requires it or a competent authority makes a valid request.',
        ],
      },
      {
        id: 'device',
        title: '6. Device information',
        paragraphs: [
          'The Device information page only reads what your browser provides (operating system, browser, screen, network) and shows it on your device. It only leaves your device when you copy it or attach it to feedback yourself.',
        ],
      },
      {
        id: 'retention',
        title: '7. Retention and deletion',
        paragraphs: [
          'Account and project data is kept for as long as the account and the project exist. Sign-in session history, including IP addresses and User-Agents, is kept until the account is deleted.',
          'You cannot delete your account yourself yet; ask an administrator. Deleting an account also deletes its sessions and project memberships. Deleting a project also deletes its screens, tags, code, translations and published versions.',
        ],
      },
      {
        id: 'security',
        title: '8. Security',
        paragraphs: [
          'The system uses password hashing, role and project permissions, sign-in rate limits and HttpOnly cookies. Operators should serve the application over HTTPS and restrict network access as suits an industrial environment.',
          'Uploaded images are served through public links, so do not upload images that contain sensitive information.',
        ],
      },
      {
        id: 'rights',
        title: '9. Your rights',
        paragraphs: ['You can:'],
        items: [
          'View and update your full name in User Profile.',
          'Change your password and sign out at any time.',
          'Ask an administrator to provide, correct or delete your personal data, as the law and your organization’s procedures allow.',
        ],
      },
      {
        id: 'contact',
        title: '10. Updates and contact',
        paragraphs: [
          'This policy may be updated when the application changes; the last update date is shown at the top of the page.',
          'For any question about personal data, send feedback from Settings > Support or contact your system administrator.',
        ],
      },
    ],
  },
  zh: {
    intro:
      '本政策说明 FINE Designer 在您使用应用时收集哪些数据、数据的用途以及保护方式。系统由您所在的组织部署，运营方负责管理其服务器上的数据。',
    sections: [
      {
        id: 'collected',
        title: '1. 收集的数据',
        paragraphs: ['本应用会存储以下数据：'],
        items: [
          '账号信息：用户名、姓名、角色、状态以及创建和更新时间。本应用不收集电子邮箱或电话号码。',
          '登录会话：登录时间、会话有效期、IP 地址和浏览器标识字符串（User-Agent）。',
          '项目内容：项目、画面、控件、标签、数据绑定、代码、翻译、发布版本和上传的图片。',
          '数据服务器的连接配置（例如 OPC UA 地址）以及从设备读取的数值。',
        ],
      },
      {
        id: 'purposes',
        title: '2. 数据用途',
        paragraphs: ['这些数据用于：'],
        items: [
          '身份验证、保持登录状态和权限控制。',
          '存储、显示和运行您设计的项目与画面。',
          '保护系统，例如限制登录尝试次数、撤销被滥用的会话。',
          '在您主动发送附带设备信息的反馈时提供技术支持。',
        ],
      },
      {
        id: 'passwords',
        title: '3. 密码与会话',
        paragraphs: [
          '密码以 bcrypt 哈希形式存储，任何人都无法读取原始密码。会话刷新令牌以 SHA-256 哈希形式存储，每次使用后都会更换；如果旧令牌被重复使用，整个会话将被撤销。',
          '访问令牌只保存在页面内存中，并在短时间后过期（默认 15 分钟）。修改密码会结束您的所有登录会话。',
        ],
      },
      {
        id: 'cookies',
        title: '4. Cookie 与浏览器存储',
        paragraphs: ['本应用只使用运行所必需的 Cookie 和浏览器存储，不使用广告或跟踪 Cookie：'],
        items: [
          '会话 Cookie（默认名称 fine_refresh_token）：HttpOnly，仅发送到 /api/auth，默认最长保持登录 7 天。',
          'localStorage：浅色或深色主题、界面语言、各项目的运行时语言，以及用于显示谁正在打开项目的随机浏览器 ID。',
        ],
      },
      {
        id: 'sharing',
        title: '5. 数据共享',
        paragraphs: ['您的数据不会被出售或用于广告，仅在以下情况下共享：'],
        items: [
          '您打开设计器时：同一项目的其他成员可以看到您的显示名称和用户名，以及您保存的更改。',
          '您使用 AI 设计助手或 AI 翻译时：您的请求、参考图片、画面设计数据、项目的标签列表（名称、地址、数据类型）以及待翻译的内容会发送到运营方配置的 AI 网关。账号信息和密码不会被发送。',
          '浏览器从 Google Fonts 加载字体时，会将您的 IP 地址和 User-Agent 发送给 Google。',
          '法律要求或主管机关提出合法请求时。',
        ],
      },
      {
        id: 'device',
        title: '6. 设备信息',
        paragraphs: [
          '“设备信息”页面只读取浏览器提供的数据（操作系统、浏览器、屏幕、网络），并直接在您的设备上显示。只有当您主动复制或将其附加到反馈中时，这些信息才会离开您的设备。',
        ],
      },
      {
        id: 'retention',
        title: '7. 数据保留与删除',
        paragraphs: [
          '账号和项目数据在账号和项目存在期间保留。登录会话记录（包括 IP 地址和 User-Agent）会保留到账号被删除为止。',
          '目前您无法自行删除账号，请联系管理员。删除账号时，其登录会话和项目成员身份也会被删除。删除项目时，项目的画面、标签、代码、翻译和发布版本也会被删除。',
        ],
      },
      {
        id: 'security',
        title: '8. 安全',
        paragraphs: [
          '系统采用密码哈希、基于角色和项目的权限控制、登录频率限制以及 HttpOnly Cookie。运营方应通过 HTTPS 提供本应用，并根据工业环境的要求限制网络访问。',
          '上传的图片通过公开链接提供，因此请不要上传包含敏感信息的图片。',
        ],
      },
      {
        id: 'rights',
        title: '9. 您的权利',
        paragraphs: ['您可以：'],
        items: [
          '在“个人资料”中查看和更新您的姓名。',
          '随时修改密码和登出。',
          '在法律和组织流程允许的范围内，要求管理员提供、更正或删除您的个人数据。',
        ],
      },
      {
        id: 'contact',
        title: '10. 政策更新与联系方式',
        paragraphs: [
          '本政策可能随应用变化而更新，最后更新日期显示在页面顶部。',
          '如对个人数据有任何疑问，请在“设置 > 支持”中发送反馈，或联系系统管理员。',
        ],
      },
    ],
  },
}

export const LEGAL_DOCUMENTS: Record<LegalDocumentKey, LocalizedContent<LegalDocumentContent>> = {
  terms: TERMS,
  privacy: PRIVACY,
}
