本目录放置随包 Node 运行时（绿色包三件套之一，架构 §7.2）。

做法 A（正式分发推荐）：从 nodejs.org 下载 win-x64 免安装 ZIP（node-v22.x 或 v24.x），
  把解压出的 node.exe 放入本目录（runtime\node.exe）。锁定小版本并写入交付说明
  ——Node 升级=口径变更事件（架构 §8）。

做法 B（本机已有环境）：留空即可，启动.bat 自动改用 PATH 中的 node（要求 >=22.5）。
  低版本无 node:sqlite 时自动落 JSON 回退方言，仅存储形态不同、接口语义不变。
