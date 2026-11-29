# 字体 / Fonts

这个目录不附带字体文件，仓库里也没有任何商业字体。程序用 `config.json` 的 `fontFile` 决定画 UI 用哪套字：

- **用原神 UI 同款的汉仪文黑**：把 `HYWenHei-Extended.ttf` 放进这个目录（`fontFile` 默认就指向它），
  或者放到任意位置、把 `fontFile` 改成那个路径。字体版权归汉仪字库，只适合个人非商业使用。
- **用别的字体**：`fontFile` 填你自己的 `.ttf` / `.otf` / `.ttc` 路径即可，字体族名叫什么都不用管——
  程序会用内部别名注册它。
- **什么都不想填**：把 `fontFile` 留空、或指向一个不存在的文件，程序会退回系统无衬线字体
  （Windows 上是微软雅黑，macOS 是苹方，Linux 上找 Noto Sans CJK）。

`fontFile` 可以是相对 `config.json` 的路径，也可以是绝对路径。

---

This folder ships no font files, and the repository contains no commercial typeface. The UI font is
whatever `fontFile` in `config.json` points at:

- Point it at a `.ttf` / `.otf` / `.ttc` you own. The family name inside the file does not matter —
  it is registered under an internal alias.
- Leave it empty, or point it at a file that does not exist, to fall back to the system sans-serif
  (Microsoft YaHei on Windows, PingFang on macOS, Noto Sans CJK on Linux).

The path may be relative to `config.json` or absolute.
