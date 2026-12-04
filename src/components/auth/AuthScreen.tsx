'use client';

export function AuthScreen() {
  return (
    <div
      id="auth-screen-root"
      className="no-print"
      style={{
        display: 'flex',
        minHeight: 'calc(100vh - 40px)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        className="auth-card"
        style={{
          maxWidth: '440px',
          width: '100%',
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '10px',
          padding: '32px',
        }}
      >
        <div
          style={{
            textAlign: 'center',
            color: '#475569',
            fontSize: '15px',
            fontWeight: 600,
          }}
        >
          সিস্টেম চালু হচ্ছে...
        </div>
      </div>
    </div>
  );
}
