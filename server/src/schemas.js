const { z } = require('zod')

const requiredString = (message) =>
  z.string({
    error: (issue) => (issue.input === undefined ? message : undefined),
  })

const email = requiredString('Email is required.')
  .trim()
  .min(1, 'Email is required.')
  .max(254, 'Email is too long.')
  .email('Enter a valid email address.')

const password = requiredString('Password is required.')
  .min(6, 'Password must be at least 6 characters.')
  .max(128, 'Password is too long.')

const name = requiredString('Name is required.')
  .trim()
  .min(2, 'Name must be at least 2 characters.')
  .max(80, 'Name is too long.')

const registerSchema = z.object({ name, email, password })

const loginSchema = z.object({
  email: requiredString('Email is required.').trim().min(1, 'Email is required.'),
  password: requiredString('Password is required.').min(1, 'Password is required.'),
})

// Partial: the client only sends fields the user actually changed.
const updateMeSchema = z
  .object({
    name: name.optional(),
    email: email.optional(),
    password: password.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update.' })

const listScansSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(120).optional(),
  result: z.string().trim().max(60).optional(),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'From must be a date like YYYY-MM-DD.')
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'To must be a date like YYYY-MM-DD.')
    .optional(),
})

module.exports = { registerSchema, loginSchema, updateMeSchema, listScansSchema }
