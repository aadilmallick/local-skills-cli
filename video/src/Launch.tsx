import type { ReactNode } from "react";
import { AbsoluteFill, Easing, interpolate, Sequence, useCurrentFrame } from "remotion";
import { loadFont } from "@remotion/google-fonts/SpaceGrotesk";
import { loadFont as loadMonoFont } from "@remotion/google-fonts/JetBrainsMono";
import { content } from "./content";

const display = loadFont().fontFamily;
const mono = loadMonoFont().fontFamily;

const ink = "#07110f";
const panel = "#0b1916";
const mint = "#8fffc8";
const acid = "#c5ff75";
const line = "#1d3930";
const slate = "#94a3b8";
const dim = "#64748b";

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};
const ease = Easing.bezier(0.16, 1, 0.3, 1);

const Backdrop: React.FC = () => {
  const frame = useCurrentFrame();
  const drift = interpolate(frame, [0, 1350], [0, 60]);
  const glow = 0.1 + Math.sin(frame / 55) * 0.03;
  return (
    <AbsoluteFill style={{ backgroundColor: ink }}>
      <AbsoluteFill
        style={{
          backgroundImage:
            `linear-gradient(rgba(143,255,200,0.07) 1px, transparent 1px), ` +
            `linear-gradient(90deg, rgba(143,255,200,0.07) 1px, transparent 1px)`,
          backgroundSize: "64px 64px",
          backgroundPosition: `${drift}px ${drift}px`,
          maskImage: "radial-gradient(ellipse at 50% 40%, black, transparent 78%)",
          WebkitMaskImage: "radial-gradient(ellipse at 50% 40%, black, transparent 78%)",
        }}
      />
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at 50% 42%, rgba(143,255,200,${glow}), transparent 58%)`,
        }}
      />
    </AbsoluteFill>
  );
};

const Scene: React.FC<{ durationInFrames: number; children: ReactNode }> = ({
  durationInFrames,
  children,
}) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(
    frame,
    [0, 14, durationInFrames - 14, durationInFrames],
    [0, 1, 1, 0],
    clamp,
  );
  const lift = interpolate(frame, [0, 14], [20, 0], clamp);
  return (
    <AbsoluteFill style={{ opacity, translate: `0px ${lift}px` }}>{children}</AbsoluteFill>
  );
};

const Reveal: React.FC<{
  delay: number;
  children: ReactNode;
  style?: React.CSSProperties;
  rise?: number;
}> = ({ delay, children, style, rise = 22 }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [delay, delay + 12], [0, 1], clamp);
  const y = interpolate(frame, [delay, delay + 12], [rise, 0], { ...clamp, easing: ease });
  return <div style={{ opacity, translate: `0px ${y}px`, ...style }}>{children}</div>;
};

const Typed: React.FC<{ text: string; delay: number; speed?: number }> = ({
  text,
  delay,
  speed = 1.8,
}) => {
  const frame = useCurrentFrame();
  const shown = Math.max(0, Math.min(text.length, Math.floor((frame - delay) * speed)));
  const typing = shown > 0 && shown < text.length;
  const caretOn = Math.floor(frame / 8) % 2 === 0;
  return (
    <span>
      {text.slice(0, shown)}
      {typing || (shown === 0 && frame >= delay) ? (
        <span style={{ color: mint, opacity: caretOn ? 1 : 0 }}>▌</span>
      ) : null}
    </span>
  );
};

const Prompt: React.FC = () => (
  <>
    <span style={{ color: mint }}>~</span>
    <span style={{ color: dim }}> $ </span>
  </>
);

const Terminal: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        width: 1640,
        borderRadius: 28,
        border: `1px solid ${line}`,
        backgroundColor: panel,
        boxShadow: "0 40px 120px rgba(0,0,0,0.55)",
        overflow: "hidden",
        fontFamily: mono,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: `1px solid ${line}`,
          padding: "22px 34px",
          fontSize: 22,
          letterSpacing: 3,
          color: dim,
        }}
      >
        <div style={{ display: "flex", gap: 12 }}>
          <span style={{ width: 14, height: 14, borderRadius: 999, background: "#ff6b6b" }} />
          <span style={{ width: 14, height: 14, borderRadius: 999, background: "#ffd166" }} />
          <span style={{ width: 14, height: 14, borderRadius: 999, background: mint }} />
        </div>
        <span>{content.name.toUpperCase()} / TERMINAL</span>
        <span style={{ color: "rgba(143,255,200,0.6)" }}>{content.version}</span>
      </div>
      <div style={{ padding: "38px 52px", fontSize: 31, lineHeight: 1.55, color: "#e2e8f0" }}>
        {content.commands.map((entry, index) => {
          const start = 12 + index * 98;
          const opacity = interpolate(frame, [start, start + 10], [0, 1], clamp);
          const resultOpacity = interpolate(frame, [start + 44, start + 54], [0, 1], clamp);
          const isJson = entry.result.startsWith("{");
          return (
            <div key={entry.command} style={{ marginTop: index === 0 ? 0 : 26, opacity }}>
              <div>
                <Prompt />
                <Typed text={entry.command} delay={start + 2} speed={2.1} />
              </div>
              <div
                style={{
                  color: isJson ? acid : mint,
                  fontSize: 27,
                  marginTop: 4,
                  opacity: resultOpacity,
                  fontFamily: isJson ? mono : display,
                }}
              >
                {entry.result}
              </div>
            </div>
          );
        })}
        <div
          style={{
            marginTop: 28,
            opacity: interpolate(frame, [400, 412], [0, 1], clamp),
            color: dim,
            fontSize: 24,
          }}
        >
          One library. Every agent reads the same SKILL.md.
        </div>
      </div>
    </div>
  );
};

const GuiMock: React.FC = () => {
  const frame = useCurrentFrame();
  const tick = interpolate(frame, [110, 122], [0, 1], clamp);
  const toast = interpolate(frame, [124, 134, 250, 262], [0, 1, 1, 0], clamp);
  const agentColors = ["#0f7a55", "#0f7a55", "#0f7a55", "#9aa8a0"];
  return (
    <div
      style={{
        width: 1640,
        height: 900,
        borderRadius: 26,
        border: `1px solid ${line}`,
        backgroundColor: "#f2f5f0",
        overflow: "hidden",
        boxShadow: "0 40px 120px rgba(0,0,0,0.55)",
        fontFamily: display,
        color: "#12251e",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 18,
          padding: "18px 26px",
          background: "#ffffff",
          borderBottom: "1px solid #d5e0d8",
          fontFamily: mono,
          fontSize: 21,
          color: "#5c7168",
        }}
      >
        <div style={{ display: "flex", gap: 10 }}>
          <span style={{ width: 13, height: 13, borderRadius: 999, background: "#ff6b6b" }} />
          <span style={{ width: 13, height: 13, borderRadius: 999, background: "#ffd166" }} />
          <span style={{ width: 13, height: 13, borderRadius: 999, background: "#0f7a55" }} />
        </div>
        <span style={{ flex: 1, textAlign: "center" }}>local-skills gui · 127.0.0.1:4310/#token</span>
        <span style={{ color: "#0f7a55" }}>● local</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "430px 1fr", gap: 26, padding: 28 }}>
        <div
          style={{
            background: "#ffffff",
            border: "1px solid #d5e0d8",
            borderRadius: 18,
            padding: 22,
          }}
        >
          <div style={{ fontSize: 30, fontWeight: 700, marginBottom: 14 }}>
            Skills <span style={{ color: "#0f7a55", fontSize: 22 }}>4</span>
          </div>
          <div style={{ display: "flex", gap: 10, marginBottom: 18 }}>
            <div
              style={{
                flex: 1,
                textAlign: "center",
                background: "#0f7a55",
                color: "#fff",
                borderRadius: 12,
                padding: "12px 0",
                fontWeight: 600,
                fontSize: 21,
              }}
            >
              + New skill
            </div>
            <div
              style={{
                flex: 1,
                textAlign: "center",
                background: "#fff",
                border: "1px solid #d5e0d8",
                borderRadius: 12,
                padding: "12px 0",
                fontWeight: 600,
                fontSize: 21,
              }}
            >
              + Add skill
            </div>
          </div>
          {content.guiSkills.map((skill, index) => (
            <Reveal key={skill.name} delay={8 + index * 6} rise={10}>
              <div
                style={{
                  border: skill.active ? "1px solid #b7dfca" : "1px solid transparent",
                  background: skill.active ? "#e2f3ea" : "transparent",
                  borderRadius: 14,
                  padding: "13px 16px",
                  marginBottom: 8,
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <span style={{ fontFamily: mono, fontSize: 23, fontWeight: 600, flex: 1 }}>
                  {skill.name}
                </span>
                <span style={{ display: "flex", gap: 5 }}>
                  {skill.linked.map((on, dotIndex) => (
                    <span
                      key={dotIndex}
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 999,
                        background: on ? "#0f7a55" : "#c6d2ca",
                      }}
                    />
                  ))}
                </span>
              </div>
            </Reveal>
          ))}
          <div
            style={{
              marginTop: 18,
              fontFamily: mono,
              fontSize: 16,
              letterSpacing: 2,
              color: "#5c7168",
            }}
          >
            LIBRARY · ~/.local-skills/skills
          </div>
        </div>
        <div
          style={{
            background: "#ffffff",
            border: "1px solid #d5e0d8",
            borderRadius: 18,
            padding: "26px 30px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontFamily: mono, fontSize: 40, fontWeight: 700 }}>release-notes</span>
            <span style={chip("#e2f3ea", "#0a5b3f")}>library</span>
            <span style={chip("#e2f3ea", "#0a5b3f")}>valid</span>
          </div>
          <div style={{ fontSize: 24, color: "#365046", marginTop: 8 }}>
            Write release notes from git history and merged pull requests
          </div>
          <div style={{ marginTop: 22, fontFamily: mono, fontSize: 15, letterSpacing: 2, color: "#5c7168" }}>
            WHERE IT IS LINKED
          </div>
          <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
            {[
              { label: "Claude Code", path: "~/.claude/skills/release-notes", checked: true, delay: 30 },
              { label: "Codex", path: "~/.codex/skills/release-notes", checked: true, delay: 44 },
              {
                label: "Antigravity",
                path: "~/.gemini/antigravity/skills/release-notes",
                checked: true,
                delay: 58,
              },
              { label: "Shared .agents", path: "~/.agents/skills/release-notes", checked: false, delay: 72 },
            ].map((row, index) => {
              const isFourth = index === 3;
              const boxOpacity = isFourth ? tick : 1;
              return (
                <Reveal key={row.label} delay={row.delay} rise={10}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 14,
                      border: "1px solid #e6ede7",
                      borderRadius: 12,
                      padding: "12px 16px",
                      background: "#fbfcfb",
                    }}
                  >
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 6,
                        border: isFourth
                          ? `2px solid ${boxOpacity > 0.5 ? "#0f7a55" : "#b9c7bf"}`
                          : "none",
                        background: isFourth ? (boxOpacity > 0.5 ? "#0f7a55" : "#fff") : "#0f7a55",
                        color: "#fff",
                        fontSize: 16,
                        lineHeight: "20px",
                        textAlign: "center",
                        fontWeight: 700,
                      }}
                    >
                      {isFourth ? (boxOpacity > 0.5 ? "✓" : "") : "✓"}
                    </span>
                    <span style={{ fontSize: 23, fontWeight: 600, width: 210 }}>{row.label}</span>
                    <span
                      style={{
                        ...chip("#e2f3ea", "#0a5b3f"),
                        background: isFourth && boxOpacity > 0.5 ? "#e2f3ea" : "#eef2ee",
                        color: isFourth && boxOpacity > 0.5 ? "#0a5b3f" : "#5c7168",
                      }}
                    >
                      {isFourth && boxOpacity > 0.5 ? "LINKED" : isFourth ? "NONE" : "LINKED"}
                    </span>
                    <span style={{ fontFamily: mono, fontSize: 18, color: "#5c7168" }}>{row.path}</span>
                  </div>
                </Reveal>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 18, alignItems: "center" }}>
            <span
              style={{
                background: "#0f7a55",
                color: "#fff",
                borderRadius: 12,
                padding: "12px 24px",
                fontWeight: 600,
                fontSize: 22,
              }}
            >
              Link checked
            </span>
            <span style={button()}>Unlink checked</span>
            <span style={button()}>Validate</span>
            <span style={{ ...button(), background: "#fde7e4", color: "#b42318", borderColor: "#efb4ad" }}>
              Remove skill
            </span>
          </div>
          <div
            style={{
              marginTop: 20,
              background: "#0e231c",
              borderRadius: 14,
              padding: "18px 22px",
              fontFamily: mono,
              fontSize: 19,
              lineHeight: 1.6,
              color: "#dcefe5",
              height: 208,
              overflow: "hidden",
            }}
          >
            <div style={{ color: mint }}>---</div>
            <div style={{ color: mint }}>name: release-notes</div>
            <div style={{ color: mint }}>description: Write release notes from git history…</div>
            <div style={{ color: mint }}>---</div>
            <div style={{ marginTop: 8 }}># Release Notes</div>
            <div style={{ color: slate }}>## When to use</div>
            <div style={{ color: slate }}>Use when the user asks for release notes.</div>
          </div>
          <div
            style={{
              position: "absolute",
              right: 70,
              bottom: 78,
              opacity: toast,
              background: ink,
              color: "#f1fbf6",
              borderRadius: 999,
              padding: "14px 28px",
              fontSize: 22,
              fontWeight: 600,
              boxShadow: "0 18px 40px rgba(0,0,0,0.25)",
            }}
          >
            Linked release-notes to 4 target(s).
          </div>
          <div style={{ display: "none" }}>{agentColors.length}</div>
        </div>
      </div>
    </div>
  );
};

function chip(background: string, color: string): React.CSSProperties {
  return {
    display: "inline-block",
    fontFamily: mono,
    fontSize: 15,
    fontWeight: 700,
    letterSpacing: 1,
    textTransform: "uppercase",
    background,
    color,
    borderRadius: 7,
    padding: "6px 9px",
  };
}

function button(): React.CSSProperties {
  return {
    background: "#ffffff",
    border: "1px solid #d5e0d8",
    borderRadius: 12,
    padding: "12px 22px",
    fontWeight: 600,
    fontSize: 22,
    color: "#12251e",
  };
}

const Guarantee: React.FC<{
  icon: string;
  title: string;
  caption: string;
  delay: number;
}> = ({ icon, title, caption, delay }) => (
  <Reveal delay={delay} rise={26}>
    <div
      style={{
        width: 390,
        padding: "36px 34px",
        borderRadius: 24,
        border: `1px solid ${line}`,
        backgroundColor: "rgba(11,25,22,0.85)",
      }}
    >
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 58,
          height: 58,
          borderRadius: 16,
          backgroundColor: "rgba(143,255,200,0.1)",
          color: mint,
          fontFamily: mono,
          fontSize: 26,
        }}
      >
        {icon}
      </div>
      <div style={{ marginTop: 24, fontSize: 42, fontWeight: 600, color: "#f8fafc" }}>{title}</div>
      <div style={{ marginTop: 10, fontSize: 25, color: slate, fontFamily: mono }}>{caption}</div>
    </div>
  </Reveal>
);

export const Launch: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: ink, fontFamily: display, color: "#f8fafc" }}>
      <Backdrop />

      <Sequence durationInFrames={150} name="Problem">
        <Scene durationInFrames={150}>
          <AbsoluteFill
            style={{
              alignItems: "center",
              justifyContent: "center",
              padding: "0 140px",
              textAlign: "center",
            }}
          >
            <div
              style={{
                fontFamily: mono,
                fontSize: 26,
                letterSpacing: 6,
                textTransform: "uppercase",
                color: dim,
                marginBottom: 36,
              }}
            >
              the problem
            </div>
            <div style={{ fontSize: 104, fontWeight: 600, lineHeight: 1.1, letterSpacing: -3 }}>
              {content.problem[0]}
              <br />
              <span style={{ color: slate }}>{content.problem[1]}</span>
              <br />
              <span style={{ color: acid }}>{content.problem[2]}</span>
            </div>
            <div style={{ marginTop: 40, fontSize: 34, color: slate }}>{content.problemNote}</div>
          </AbsoluteFill>
        </Scene>
      </Sequence>

      <Sequence from={138} durationInFrames={200} name="Introducing">
        <Scene durationInFrames={200}>
          <AbsoluteFill
            style={{
              alignItems: "center",
              justifyContent: "center",
              padding: "0 140px",
              textAlign: "center",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 22,
                fontFamily: mono,
                fontSize: 26,
                letterSpacing: 6,
                textTransform: "uppercase",
                color: mint,
                marginBottom: 30,
              }}
            >
              <span style={{ fontSize: 40 }}>◈</span> introducing {content.name}
            </div>
            <div
              style={{
                fontSize: 196,
                fontWeight: 700,
                letterSpacing: -9,
                lineHeight: 1,
                color: "#f8fafc",
              }}
            >
              local<span style={{ color: mint }}>-skills</span>
            </div>
            <div style={{ marginTop: 30, fontSize: 54, color: slate, letterSpacing: -1 }}>
              {content.tagline}
            </div>
          </AbsoluteFill>
        </Scene>
      </Sequence>

      <Sequence from={326} durationInFrames={440} name="CLI demo">
        <Scene durationInFrames={440}>
          <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
            <Terminal />
          </AbsoluteFill>
        </Scene>
      </Sequence>

      <Sequence from={754} durationInFrames={330} name="GUI demo">
        <Scene durationInFrames={330}>
          <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
            <div style={{ position: "relative" }}>
              <GuiMock />
              <div
                style={{
                  position: "absolute",
                  left: -36,
                  top: -34,
                  background: ink,
                  border: `1px solid ${line}`,
                  borderRadius: 14,
                  padding: "10px 22px",
                  fontFamily: mono,
                  fontSize: 25,
                  color: mint,
                }}
              >
                <Prompt />
                {content.guiCommand}
              </div>
            </div>
          </AbsoluteFill>
        </Scene>
      </Sequence>

      <Sequence from={1072} durationInFrames={150} name="Guarantees">
        <Scene durationInFrames={150}>
          <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: "0 90px" }}>
            <div style={{ fontSize: 60, fontWeight: 600, letterSpacing: -2, marginBottom: 46 }}>
              Small tool. <span style={{ color: slate }}>Clear rules.</span>
            </div>
            <div style={{ display: "flex", gap: 24 }}>
              {content.guarantees.map((item, index) => (
                <Guarantee
                  key={item.title}
                  icon={item.icon}
                  title={item.title}
                  caption={item.caption}
                  delay={12 + index * 9}
                />
              ))}
            </div>
          </AbsoluteFill>
        </Scene>
      </Sequence>

      <Sequence from={1210} durationInFrames={140} name="Install">
        <Scene durationInFrames={140}>
          <AbsoluteFill
            style={{
              alignItems: "center",
              justifyContent: "center",
              padding: "0 120px",
              textAlign: "center",
            }}
          >
            <div
              style={{
                fontSize: 112,
                fontWeight: 700,
                letterSpacing: -5,
                lineHeight: 1,
                color: "#f8fafc",
              }}
            >
              local<span style={{ color: mint }}>-skills</span>
            </div>
            <div style={{ marginTop: 20, fontSize: 38, color: slate }}>{content.tagline}</div>
            <div
              style={{
                marginTop: 40,
                fontFamily: mono,
                fontSize: 25,
                color: acid,
                background: panel,
                border: `1px solid ${line}`,
                borderRadius: 14,
                padding: "16px 26px",
              }}
            >
              $ {content.install}
            </div>
            <div
              style={{
                marginTop: 34,
                display: "flex",
                gap: 36,
                fontFamily: mono,
                fontSize: 29,
                color: mint,
              }}
            >
              <span>{content.repo}</span>
              <span style={{ color: line }}>|</span>
              <span style={{ color: acid }}>{content.site}</span>
            </div>
          </AbsoluteFill>
        </Scene>
      </Sequence>
    </AbsoluteFill>
  );
};
