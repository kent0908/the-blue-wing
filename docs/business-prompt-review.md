# 商務提示詞事後調查

入口為 `/admin/business` 的「提示詞審查」。已驗證的管理員可以用公司名稱、Email、使用者 ID、商務帳號 UUID 或請求編號搜尋。請求編號支援藍翼紀錄、用戶端請求、供應商回執及任務 ID。「只看風險與攔截」會保留被商務入口拒絕的請求及已識別的供應商政策拒絕。一般生成失敗仍可在全部紀錄查詢。

SIRAYA 和工作流的已建立任務直接使用既有生成紀錄。新發生的送出前攔截與 Sand 批次從版本生效後開始記錄。Sand 的「已受理」表示批次送出成功，後續每支影片的結果以批次明細為準。草稿及一般站點的生成不在此範圍。若另存調查事件失敗，伺服器會記錄寫入故障，原生成的處理結果維持原樣。

商務生成、工作流與 Sand 批次的普通主題關鍵字命中會列入「只看風險與攔截」。例如兒童畫展或反毒宣導可正常送出。命中類別、生成狀態與供應商拒絕原因分開記錄。涉及未成年人的成人生成仍有送出前保護。此調整套用於新提交，舊紀錄保留當時的判定。

## 指定原文查閱人員

新安裝的審查員名單為空。具有資料庫管理權的人員確認管理員身分後，才能將其使用者 ID 加入名單。以下為參數化 SQL，`$1` 綁定已確認的使用者 ID。

```sql
insert into business_prompt_reviewers (user_id)
select id from users
where id = $1 and role = 'admin' and email_verified and status = 'active'
on conflict do nothing;
```

撤銷時執行下列語句，下一次原文查閱即重新檢查權限。

```sql
delete from business_prompt_reviewers where user_id = $1;
```

查閱者選擇用途後才可打開原文。系統於同一資料庫操作寫入查閱者、時間、紀錄編號與用途，稽核事件類型為 `prompt_original_read`。因偵測到金鑰而攔截的請求只保留原因，原文欄位留空。舊版未保存的攔截內容無法追溯。

資料表安裝指令為 `node scripts/migrate-business-prompt-review.cjs`。
