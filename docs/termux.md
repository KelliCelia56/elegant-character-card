# Termux 启动排查

[安装与升级](../README.md#安装或升级) · [AI 提示词](../README.md#让-ai-帮你安装或升级)

请在手机的普通 Termux 窗口运行。安装和升级都用同一条命令。

```sh
npm install -g @kellicelia56/ecc@latest
```

## 三处验收

在普通 Termux、dsh（3080）、dsh-ubuntu（3081）各自的会话中复制下面这段命令。两个 Agent 都要调用自己的 Shell 执行。

```sh
command -v ecc &&
readlink -f "$(command -v ecc)" &&
ecc --version &&
ecc --help
echo "退出码 $?"
```

这台手机上的日常入口是 `$PREFIX/bin/ecc`。三个环境都应能显示帮助，退出码为 `0`，版本与 `npm view @kellicelia56/ecc@latest version` 一致。真实路径应指向 Termux 的全局安装目录，末尾为 `/lib/node_modules/@kellicelia56/ecc/dist/cli/index.js`。

## ADB 安装后提示 No command ecc found

这台手机通过 ADB 安装时，`su` 切换了进程的 UID，进程仍在 KernelSU 的 `ksu` 安全域中。日志显示软链接的 SELinux 标签只有 `u:object_r:app_data_file:s0`，缺少 Termux 的应用分类。普通 Termux 的 Bash 读取 `ecc` 软链接时被拒绝，查找命令便失败了。安装进程本身却能正常执行，单独在 ADB 里看版本容易漏掉这个问题。

**先在普通 Termux 核对入口。** 这里的 `$PREFIX` 应与 `npm prefix -g` 一致。若 `ecc` 命中别名或其他程序，先用 `type -a ecc` 找到来源。

```sh
id -Z
npm prefix -g
type -a ecc
ls -ldZ "$PREFIX/bin/ecc" "$PREFIX/bin/node" "$PREFIX/lib/node_modules/@kellicelia56/ecc"
readlink -f "$PREFIX/bin/ecc"
```

若软链接存在却无法读取，检查 `ls -lZ` 是否显示 `Permission denied`，比较同一应用的分类后缀。可在有 root 权限的 ADB shell 里用 `dmesg | grep 'avc:.*denied' | grep 'name="ecc"'` 查拒绝记录。本次拒绝记录含 `comm="bash"`、`tclass=lnk_file` 和 `denied { read }`。

### 恢复 Termux 的默认标签

仅当日志和文件标签都表明 Termux 缺少应用分类时使用这一步。核对应用 UID、包名和安装位置，在有 root 权限的 ADB shell 中预览变更。以下路径适用于标准版 Termux。

```sh
t=/data/data/com.termux/files/usr
pkg="$t/lib/node_modules/@kellicelia56/ecc"
ls -ldZ "$t/bin/ecc" "$t/bin/elegant-character-card" "$pkg"
readlink -f "$t/bin/ecc" "$t/bin/elegant-character-card"
restorecon -n -D -R -F -v "$pkg"
restorecon -n -D -F -v "$t/bin/ecc" "$t/bin/elegant-character-card"
```

确认预览的目标分类与 Termux 相符后执行。若某个入口缺失或指向其他工具，请从预览和修复命令中去掉该路径。

```sh
restorecon -D -R -F "$pkg"
restorecon -D -F "$t/bin/ecc" "$t/bin/elegant-character-card"
```

回到普通 Termux，运行 `hash -r`，重新做三处验收。若文件确实缺失，在普通 Termux 中重新执行安装命令。若用 ADB 自动化，先核对实际进程的 UID、`id -Z` 和 `ls -lZ`，安装时优先使用普通 Termux 会话。保留 SELinux 的强制执行模式。

## 终端可用，Agent 报 bad interpreter 或 ENOENT

脚本首行通常是 `#!/usr/bin/env node`。部分 Android Agent 进程缺少 Termux 的路径转接库，找不到 `/usr/bin/env`。在报错会话用 `command -v ecc` 和 `command -v node` 核对 PATH。若命中了上面的 Termux 全局包，在普通 Termux 运行以下命令。缺少 `termux-fix-shebang` 时运行 `pkg install termux-tools`。

```sh
termux-fix-shebang "$PREFIX/bin/ecc" &&
hash -r &&
ecc --version
```

修复后首行会指向 Termux 自己的 `env`。npm 覆盖升级可能会重写首行，遇到同样错误时再执行一次修复并复测三个会话。可用 `env -u LD_PRELOAD ecc --version` 辅助检查，最终以 Agent 实际执行结果为准。

## npm 报 EEXIST

用 `npm ls -g --depth=0` 和 `ls -l "$PREFIX/bin/ecc" "$PREFIX/bin/elegant-character-card"` 确认同名入口属于哪个包。先备份冲突的脚本或链接，再处理确认属于 ECC 的入口。保留原项目源码和角色卡，归属不明时请先核实，避免用 `--force` 覆盖其他命令。
