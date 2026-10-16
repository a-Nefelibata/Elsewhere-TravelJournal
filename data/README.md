# 本地地理数据

下载快照：2026-10-14，校验值见 `geography/sha256.json`。运行应用不下载地图或城市数据，也不使用在线地理搜索 API。

| 资源 | 来源 | 用途与许可 |
| --- | --- | --- |
| countryInfo.txt | https://download.geonames.org/export/dump/countryInfo.txt | GeoNames 国家/地区与固定大洲归属，CC BY 4.0 |
| cities15000.zip | https://download.geonames.org/export/dump/cities15000.zip | GeoNames 人口超过 15000 或首府城市目录，CC BY 4.0 |
| admin1CodesASCII.txt | https://download.geonames.org/export/dump/admin1CodesASCII.txt | GeoNames 州/省名称，CC BY 4.0 |
| ne_110m_admin_0_countries.geojson | https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson | Natural Earth 110m 国家边界，公共领域 |

署名：GeoNames，https://www.geonames.org/ 。许可与下载说明：https://www.geonames.org/export/ ，https://creativecommons.org/licenses/by/4.0/ 。Natural Earth 许可：https://www.naturalearthdata.com/about/terms-of-use/ 。

从项目根目录执行：

```powershell
backend/.venv/Scripts/python.exe backend/scripts/import_geography.py
```

脚本按国家 code 与 `geonames:<原始 ID>` upsert，数据库内部城市 ID 保持稳定；不删除目录数据，不改变无来源 ID 的手填城市，不创建旅程或到访。全量目录 252 个国家/地区、34,162 个城市；当前快照没有城市因国家代码缺失而跳过。中文常用城市名称通过明确 GeoNames ID 补充，原始名称与别名保留用于搜索；地区保留来源中的省/州名称。国家中文展示使用浏览器 Intl.DisplayNames，国家代码与大洲仍来自固定目录。

前端 `public/data/world.geojson` 是轻量化产物，仅保留 geometry、国家 code 与名称；优先映射 Natural Earth `ISO_A2_EH`，特殊无代码边界通过 `ADM0_A3` 显式映射（KOS→XK、SOL→SO、CYN→CY）。数据源的国家/地区实体不静默并入其他目录项。110m 不覆盖所有小地区；路线城市点与文字时间轴仍可访问这些地点。地图边界不是人工示例稿中的边界。

来源 master 链接可能更新，仓库中的原始快照和 SHA256 标识本次实际内容；更新目录需要显式重新下载、导入并核对映射。本阶段测试库可导入相同目录，独立于个人数据。
