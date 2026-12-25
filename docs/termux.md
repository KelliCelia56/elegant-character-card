# Termux 安装、升级与启动排查

[安装与升级](../README.md#安装或升级) · [AI 提示词](../README.md#让-ai-帮你安装或升级)

在手机的普通 Termux 窗口安装或升级一次，两个 Agent 共用这份全局安装。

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

## dsh（3080）报 `/usr/bin/env: bad interpreter`

这台手机的 3080 由 KernelSU 在 Termux 应用外启动。它能找到 `ecc`，但启动时缺少 `termux-exec`，无法解析 npm 入口首行 `#!/usr/bin/env node` 中的 `/usr/bin/env`。把路径转接配置放进 3080 的启动脚本后，每次启动服务都会加载它，npm 覆盖安装也能直接用 `ecc`。

在 **3080 的 Shell** 中检查入口、Node.js 和预加载库。

```sh
command -v ecc
command -v node
head -n 1 "$(command -v ecc)"
echo "${LD_PRELOAD-}"
```

如果入口和 Node.js 都在 Termux 的 `$PREFIX/bin`，首行是 `#!/usr/bin/env node`，且 `LD_PRELOAD` 中缺少 `libtermux-exec`，只需给 3080 配置一次。3081 在 Ubuntu 中使用系统的 `/usr/bin/env`，可直接运行同一个入口。

在普通 Termux 中用 `ls -l "$PREFIX/lib/libtermux-exec-ld-preload.so"` 检查库文件。缺少时运行 `pkg install termux-exec`。

打开原生 dsh 的用户启动脚本。这台手机使用 `~/.dsh/detach.sh`。在加载 `~/.dsh/env.sh` 之后、`NODE="$PREFIX/bin/node"` 之前插入以下代码。

```sh
if [ -r "$PREFIX/lib/libtermux-exec-ld-preload.so" ]; then
  export TERMUX_EXEC__SYSTEM_LINKER_EXEC__MODE=disable
  case ":${LD_PRELOAD-}:" in
    *":$PREFIX/lib/libtermux-exec-ld-preload.so:"*|*":$PREFIX/lib/libtermux-exec.so:"*) ;;
    *) export LD_PRELOAD="$PREFIX/lib/libtermux-exec-ld-preload.so${LD_PRELOAD:+:$LD_PRELOAD}" ;;
  esac
fi
```

这段配置保留已有的预加载库，避免重复加载。直接执行模式让 Node.js 的 `process.execPath` 指向 `node`，方便子进程再次调用它。

在普通 Termux 运行 `bash -n ~/.dsh/detach.sh` 检查语法。等待 3080 当前任务结束，通过原来的启动器重启 3080 用户服务，重新连接后做[三处验收](#三处验收)。

验证升级时，在普通 Termux 再执行一次文首的 npm 命令，然后直接做三处验收。这台手机覆盖安装 `0.2.0` 后，三处均保留 `#!/usr/bin/env node`，直接执行 `ecc --version` 和 `ecc --help` 都成功，退出码为 `0`。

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

## npm 报 EEXIST

用 `npm ls -g --depth=0` 和 `ls -l "$PREFIX/bin/ecc" "$PREFIX/bin/elegant-character-card"` 确认同名入口属于哪个包。先备份冲突的脚本或链接，再处理确认属于 ECC 的入口。保留原项目源码和角色卡，归属不明时请先核实，避免用 `--force` 覆盖其他命令。
