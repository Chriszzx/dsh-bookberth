# Upgrade from the old package / 从旧包升级

`Chriszzx/dsh-reading-shelf` is the new name of `Chriszzx/dsh-bookshelf`.
The old bare npm name resolves to an unrelated project. Use the owner-qualified
GitHub URL, or download the package and SHA-256 file from the GitHub release.

这是 Chriszzx 的书架插件改名，不是更换书架。书籍、标注、书签和阅读位置仍保存在原 Harness 主目录下的 `bookshelf/` 中。不要用 npm 裸包名安装新旧版本，也不要移动或删除该目录。

## Replace one package, not both / 在同一配置中替换

1. Stop the active Harness profile. Back up the active Harness home (including the profile and `bookshelf/`). If you set `DSH_HOME`, back up that home, not the default `~/.dsh`.
2. In that same profile, first verify the existing package comes from `Chriszzx/dsh-bookshelf` or your saved official release archive. Remove that confirmed old package via the Harness Plugins page. Do not remove another author's package, and do not run the two releases together in one profile.
3. Install the new release and restart the same profile. Verify one Bookshelf sidebar entry, its Configure page, a book, a bookmark, an annotation, and reading position.

1. 停止当前 Harness 配置，备份其主目录（含配置和 `bookshelf/`）。若设置了 `DSH_HOME`，使用那个目录。
2. 在同一个配置中确认旧版来自 `Chriszzx/dsh-bookshelf` 或其官方归档，再从 Harness 插件页面移除该旧插件。不要移除别人的同名包，也不要在同一配置中同时启用新旧两版。
3. 安装新版本后重启同一配置，确认只显示一个书架入口，并检查插件配置页、书籍、书签、批注和阅读位置。

Replace `web` with your profile name / 把 `web` 换成你的配置名：

```sh
dsh plugin --profile web add github:Chriszzx/dsh-reading-shelf#v0.7.2
```

Do not rely on automatic updates across a package-name change. To roll back,
stop the profile, remove the new package, and reinstall the original package
using its owner-qualified v0.7.1 GitHub source or your saved official archive.
Keep the same Harness home. Restore a backup only if data is missing, and
keep a separate copy of any changes made since that backup.

不要依赖跨包名自动更新。回退时停止配置、移除新包，再用带作者名的 GitHub v0.7.1 来源或原官方归档安装旧包。保持同一个 Harness 主目录；只有发现数据缺失时才考虑恢复备份，并先保留迁移后新写入的数据。
