function AuthField({
  id,
  label,
  type = "text",
  value,
  onChange,
  placeholder,
  autoComplete,
  error = "",
  icon = null,
  inputMode,
  maxLength,
}) {
  return (
    <div className="auth-field">
      <label className="auth-label" htmlFor={id}>
        {label}
      </label>

      <div className="auth-input-wrap">
        {icon && (
          <span className="auth-input-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <input
          id={id}
          type={type}
          inputMode={inputMode}
          maxLength={maxLength}
          className={`auth-input ${!icon ? "auth-input-no-icon" : ""} ${
            error ? "auth-input-error" : ""
          }`}
          placeholder={placeholder}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          aria-invalid={Boolean(error)}
        />
      </div>

      {error && <span className="auth-field-error">{error}</span>}
    </div>
  );
}

export default AuthField;
