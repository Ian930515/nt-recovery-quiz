# 新約各卷書 · 恢復本綱目題庫

這是一個靜態答題網站，題目依據《聖經恢復本》官方綱目資料自動生成。

## 本機開啟

```bash
python3 -m http.server 8000
```

然後打開 `http://localhost:8000`。

## 重新生成官方資料

如果恢復本綱目資料有更新，可以重新抓取並生成前端資料檔：

```bash
python3 scripts/generate_nt_data.py
```

## 發佈到 GitHub Pages

1. 把這個資料夾推到 GitHub 的 `main` 分支。
2. 在 GitHub Repository Settings 開啟 Pages，來源選 `GitHub Actions`。
3. 每次推送到 `main`，workflow 會自動產生並部署網站。
