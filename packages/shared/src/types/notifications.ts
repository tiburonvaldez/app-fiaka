export type PushPlatform = 'ios' | 'android';

export type PushToken = {
  id: string;
  user_id: string;
  token: string;
  plataforma: PushPlatform;
  created_at: string;
};
