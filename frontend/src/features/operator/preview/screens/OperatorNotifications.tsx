'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, CheckCheck, CircleCheck, TimerOff, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDateTimeVN } from '@/lib/datetime';
import { OpEmpty, OpHeading, OpPagination } from '../../components/OperatorControls';
import { previewHref } from '../../components/OperatorWorkspace';
import { previewNotifications } from '../fixtures';

export function OperatorNotifications() {
  const [readIds, setReadIds] = useState<string[]>(
    previewNotifications.filter((n) => n.read).map((n) => n.id),
  );
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const unread = previewNotifications.filter((n) => !readIds.includes(n.id));
  const items = unreadOnly ? unread : previewNotifications;
  function markRead(id: string) {
    setReadIds((current) => (current.includes(id) ? current : [...current, id]));
    setPage(1);
  }
  return (
    <>
      <OpHeading
        title="Trung tâm thông báo ca trực"
        description="Theo dõi cảnh báo quá SLA, phản hồi từ đơn vị và sự cố đã giải quyết."
      >
        <Button
          variant="outline"
          disabled={unread.length === 0}
          onClick={() => {
            setReadIds(previewNotifications.map((n) => n.id));
            setPage(1);
          }}
        >
          <CheckCheck size={17} />
          Đánh dấu tất cả đã đọc
        </Button>
      </OpHeading>
      <section className="op-card">
        <div className="op-filter-bar op-no-border">
          <div className="op-tabs">
            <Button
              variant="ghost"
              aria-pressed={!unreadOnly}
              onClick={() => {
                setUnreadOnly(false);
                setPage(1);
              }}
            >
              Tất cả ({previewNotifications.length})
            </Button>
            <Button
              variant="ghost"
              aria-pressed={unreadOnly}
              onClick={() => {
                setUnreadOnly(true);
                setPage(1);
              }}
            >
              Chưa đọc ({unread.length})
            </Button>
          </div>
          <small>Trạng thái đọc chỉ lưu trong bản xem thử</small>
        </div>
        <div className="op-notification-list">
          {items.slice((page - 1) * 3, page * 3).map((item) => {
            const read = readIds.includes(item.id);
            const Icon =
              item.type === 'SLA' ? TimerOff : item.type === 'Từ chối lệnh' ? Undo2 : CircleCheck;
            return (
              <article className="op-notification" key={item.id} data-unread={!read}>
                <div
                  className={`op-notification-icon ${item.type === 'SLA' ? 'danger' : item.type === 'Từ chối lệnh' ? 'pending' : 'success'}`}
                >
                  <Icon size={21} />
                </div>
                <div>
                  <div className="op-row-between">
                    <span className="op-eyebrow">{item.type}</span>
                    <small>
                      {formatDateTimeVN(item.at)} · {read ? 'Đã đọc' : 'Chưa đọc'}
                    </small>
                  </div>
                  <h2>{item.title}</h2>
                  <p>{item.body}</p>
                  <div className="op-actions">
                    <Link
                      className="op-table-link"
                      href={previewHref(item.href)}
                      onClick={() => markRead(item.id)}
                    >
                      Mở hồ sơ
                      <ArrowUpRight size={14} />
                    </Link>
                    {!read && (
                      <Button variant="ghost" size="sm" onClick={() => markRead(item.id)}>
                        Đánh dấu đã đọc
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
          {!items.length && <OpEmpty message="Bạn đã đọc tất cả thông báo minh họa." />}
        </div>
        <OpPagination page={page} onPage={setPage} total={items.length} pageSize={3} />
      </section>
    </>
  );
}
