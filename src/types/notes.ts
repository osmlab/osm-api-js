export type OsmNoteComment = {
  date: string;
  uid: number;
  user: string;
  user_url: string;
  action: "opened" | "closed" | "commented" | "reopened" | "hidden";
  text: string;
  html: string;
};

export type OsmNote = {
  location: { lat: number; lng: number };
  id: number;
  /** `hidden` notes will only be returned if you have moderator rights */
  status: "open" | "closed" | "hidden";
  date_created: string;
  /** This property only exists if `status=closed` */
  closed_at?: string;
  comments: OsmNoteComment[];
  url: string;
  comment_url: string;
  close_url: string;
  /** the attribute only exists if `status=closed` */
  reopen_url?: string;
};
