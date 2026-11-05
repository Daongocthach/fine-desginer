# SCADA_SYSTEM — Login screen (FINE Designer widgets)

Target: Designer project **SCADA_SYSTEM** (id `62ff5a3d-6526-4654-81cb-d473af8cd675`). It already has 1 default screen.
Reference: `docs/scada-system/login.jpg` (captured from http://192.168.8.56:5173/login). Logo: `docs/scada-system/logo.png` (2138x524 PNG).

Screen: rename the existing screen to **Login**, 1920x1080, startup screen, background `#081015`.
Font everywhere: `"Segoe UI", Arial, sans-serif`.

All coordinates are absolute screen px (panel centered on 1920x1080).

| # | name | type | x | y | w | h | style |
|---|------|------|---|---|---|---|-------|
| 1 | bg | RECTANGLE | 0 | 0 | 1920 | 1080 | fill linear-gradient 90deg `#081015` 0% → `#0a141c` 42% → `#10283a` 100% (if no gradient support: `#0a141c`); no border; locked |
| 2 | loginPanel | RECTANGLE | 725 | 272 | 470 | 535 | fill `#111e29`, border 1px `#284154`, radius 8, shadow `0 24px 70px rgba(0,0,0,.53)` |
| 3 | logo | IMAGE | 756 | 303 | 270 | 66 | logo.png uploaded as project asset, fit contain, left aligned |
| 4 | eyebrow | TEXT | 756 | 403 | 260 | 14 | "SECURE OPERATOR ACCESS", 11px, weight 900, letter-spacing 1.5px, color `#9fc5dd` |
| 5 | title | TEXT | 756 | 423 | 408 | 38 | "Sign in to SCADA", 32px, weight 700, color `#eef4f8` |
| 6 | subtitle | TEXT | 756 | 466 | 408 | 47 | "Authenticated access for plant, workshop, and project-level monitoring.", 15px, line-height 1.55, color `#a8bbc8`, wrap |
| 7 | usernameLabel | TEXT | 756 | 534 | 408 | 14 | "USERNAME", 12px, weight 900, color `#abc0cf` |
| 8 | usernameInput | INPUT | 756 | 555 | 408 | 46 | bg `#081721`, border 1px `#2a3d4d`, radius 7, padding 0 13px, text `#ffffff` 16px weight 800 |
| 9 | passwordLabel | TEXT | 756 | 615 | 408 | 14 | "PASSWORD", same as #7 |
| 10 | passwordInput | INPUT | 756 | 636 | 408 | 46 | same as #8, password mode (masked) if INPUT supports it |
| 11 | rememberCheckbox | CHECKBOX | 756 | 696 | 408 | 17 | label "Keep me signed in on this device", 12px weight 700 color `#aebfca`, box 17px, accent `#35a2ba` |
| 12 | signInButton | BUTTON | 756 | 727 | 408 | 48 | text "Sign In" with lucide `shield-check` icon 18px before text (if BUTTON supports icon), bg `#123426`, border 1px `#286243`, radius 7, text `#7dedb1` 13px weight 900 |

z-order: bg < loginPanel < everything else. Do not create tags or bindings (runtime has no auth; this screen is visual only).
