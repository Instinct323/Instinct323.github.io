---
title: OpenCode 配置教程
weight: 1
---

## Installation

### Windows

如果你没有使用过 WSL，按照以下命令初始化：

```bash
wsl --install -d Ubuntu-22.04
```

完成后，通过以下命令启动 WSL：

```bash
wsl
```

随后按照 Ubuntu 的安装向导进行安装

### Ubuntu

通过以下命令安装 bun：

```bash
curl -fsSL https://bun.sh/install | bash
ln -sf ~/.bun/bin/bun ~/.bun/bin/node
ln -sf ~/.bun/bin/bun ~/.bun/bin/npm
ln -sf ~/.bun/bin/bunx ~/.bun/bin/npx
printf '[install]\nregistry = "https://registry.npmmirror.com/"\n' > ~/.bunfig.toml
```

通过命令行安装 [OpenCode](https://opencode.ai/zh)：

```bash
npm install -g @opencode/cli
```

## Configuration

配置模型凭证：

```
opencode auth login
```

启动 OC：

```
opencode
```

切换一个 free 模型，告诉它：

> 将仓库 https://github.com/Instinct323/EnvConfig.git 克隆到 /tmp/opencode/ 下新建的独立临时目录，阅读并按照其中的 opencode/config-guide.md 配置当前环境

这会在全局安装“童氏心法”，适用接下来的所有项目

## Remote

[Paseo](https://paseo.sh/zh-CN) 是一个比较成熟的远程通信方案，支持在手机、其它电脑上与 Agent 对话

电脑上通常使用以下命令安装：

```
npm install -g @getpaseo/cli
```

启动命令：

```
paseo
```

这会显示 `Pairing link`，方便你在其它设备上连接 (建议用上梯子加速)

启动后，你可以通过 [本地端口](http://127.0.0.1:6767/open-project) 访问 paseo 界面

如果要配置自启动，可以咨询 AI 配置 Windows 的 `任务计划程序` 或者 linux 的 `systemd`
