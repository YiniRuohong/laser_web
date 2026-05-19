"use client";

import { FormEvent, useState, useTransition } from "react";

import { API_BASE_URL } from "@/lib/api";

interface OrderFormProps {
  maxPendingOrders: number;
  unfinishedCount: number;
}

interface SubmissionResult {
  orderId: string;
  queueNo: number;
  status: string;
}

export function OrderForm({ maxPendingOrders, unfinishedCount }: OrderFormProps) {
  const [nickname, setNickname] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const isClosed = unfinishedCount >= maxPendingOrders;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError(null);
    setResult(null);

    if (!file) {
      setError("请先选择要雕刻的图片。");
      return;
    }

    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.append("nickname", nickname.trim());
        formData.append("image", file);

        const response = await fetch(`${API_BASE_URL}/api/orders`, {
          method: "POST",
          body: formData,
        });

        const payload = (await response.json()) as
          | SubmissionResult
          | {
              error: string;
            };

        if (!response.ok) {
          throw new Error("error" in payload ? payload.error : "提交失败");
        }

        setNickname("");
        setFile(null);
        setResult(payload as SubmissionResult);
        form.reset();
      } catch (submissionError) {
        setError(
          submissionError instanceof Error ? submissionError.message : "提交失败，请稍后重试。",
        );
      }
    });
  }

  return (
    <form className="form-grid" onSubmit={onSubmit}>
      <div className="field">
        <label htmlFor="nickname">昵称</label>
        <input
          id="nickname"
          maxLength={40}
          placeholder="例如：小王"
          required
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="image">图片</label>
        <input
          id="image"
          accept="image/png,image/jpeg,image/webp,image/gif"
          required
          type="file"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </div>

      <div className="form-note-grid">
        <p className="inline-note">建议上传已经裁切好的成品图，减少后台重复确认。</p>
        <p className="inline-note">如果当前队列满额，前台会自动暂停接单。</p>
      </div>

      <div className="button-row form-actions">
        <button className="primary" disabled={isPending || isClosed} type="submit">
          {isClosed ? "当前已满单" : isPending ? "提交中..." : "提交排单"}
        </button>
      </div>

      {isClosed ? (
        <p className="error">当前未完成订单已达到上限，暂时无法提交新订单。</p>
      ) : null}
      {error ? <p className="error">{error}</p> : null}
      {result ? (
        <p className="success">
          提交成功，订单号 <span className="code">{result.orderId}</span>，当前序号{" "}
          <span className="code">#{result.queueNo}</span>。
        </p>
      ) : null}
    </form>
  );
}
