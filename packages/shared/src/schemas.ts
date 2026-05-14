import { z } from 'zod';

export const KindleEmailSchema = z
  .string()
  .regex(/^[A-Za-z0-9._%+-]+@(free\.)?kindle\.com$/, 'Must be a valid @kindle.com address');

export const SendRequestSchema = z.object({
  url: z.string().url('Must be a valid URL'),
  substackSessionCookie: z.string().optional(),
});

export const UpdateMeSchema = z.object({
  kindleEmail: KindleEmailSchema,
});

export const OnboardingProbeSchema = z.object({
  kindleEmail: KindleEmailSchema,
});

export const ComposeCoverRequestSchema = z.object({
  title: z.string(),
  subtitle: z.string().optional(),
  author: z.string(),
  publicationName: z.string(),
  publishedAt: z.string(),
  coverImageUrl: z.string().url().optional(),
});

export type SendRequest = z.infer<typeof SendRequestSchema>;
export type UpdateMeRequest = z.infer<typeof UpdateMeSchema>;
export type OnboardingProbeRequest = z.infer<typeof OnboardingProbeSchema>;
export type ComposeCoverRequest = z.infer<typeof ComposeCoverRequestSchema>;
