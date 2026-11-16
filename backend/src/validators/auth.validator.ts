export interface LoginValidationResult {
  isValid: boolean;
  error?: string;
  sanitizedEmail?: string;
  sanitizedPassword?: string;
}

const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

/**
 * Validate and sanitize login request payload
 */
export function validateLoginInput(body: unknown): LoginValidationResult {
  if (!body || typeof body !== 'object') {
    return {
      isValid: false,
      error: 'Invalid request body. JSON object expected.',
    };
  }

  const { email, password } = body as Record<string, unknown>;

  if (typeof email !== 'string' || !email.trim()) {
    return {
      isValid: false,
      error: 'Email address is required.',
    };
  }

  const trimmedEmail = email.trim().toLowerCase();

  if (!EMAIL_REGEX.test(trimmedEmail)) {
    return {
      isValid: false,
      error: 'Please provide a valid email format.',
    };
  }

  if (typeof password !== 'string' || !password) {
    return {
      isValid: false,
      error: 'Password is required.',
    };
  }

  if (password.length > 256) {
    return {
      isValid: false,
      error: 'Password cannot exceed 256 characters.',
    };
  }

  return {
    isValid: true,
    sanitizedEmail: trimmedEmail,
    sanitizedPassword: password,
  };
}
