'use client';
import { useState } from 'react';
import { ukDateTime } from '../../lib/format';
import type { Comment } from '../../lib/types';

export default function Comments({ comments, onAdd }: { comments: Comment[]; onAdd: (body: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="comments">
      {comments.map((c) => (
        <div key={c.id}>
          {c.body}
          <div className="note">{c.author}, {ukDateTime(c.at)}</div>
        </div>
      ))}
      {open ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const body = String(new FormData(e.currentTarget).get('body'));
            void onAdd(body).then((saved) => { if (saved) setOpen(false); }); // keep the text if saving failed
          }}
        >
          <textarea name="body" aria-label="Comment" maxLength={500} rows={3} required autoFocus />
          <button className="primary">Save</button>
          <button type="button" onClick={() => setOpen(false)}>Cancel</button>
        </form>
      ) : <button onClick={() => setOpen(true)}>Add comment</button>}
    </div>
  );
}
