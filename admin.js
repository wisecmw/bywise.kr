import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY
} from "./config.js?v=20";


const $ = (id) => document.getElementById(id);


const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);


const extraFields = [
  ["brand_name", "브랜드명 (비워두면 기존 프로젝트명)"],
  ["campaign_name", "캠페인명"],
  ["episode_name", "편명"],
  ["campaign_group", "캠페인 묶음 ID (같은 브랜드·유형에서 동일 ID 사용)"],
  ["production_year", "제작 연도", "number", 1900, 2100],
  ["production_scope", "실제 담당 범위 (기획 / 촬영 / 후반 등)"],
  ["project_description", "제작 의도 / 특징 (선택)", "textarea"],
  ["hero_order", "메인 슬라이드 순서 (1~6, HOME 노출 선택 필요)", "number", 1, 6],
  ["selected_order", "대표작 6개 순서 (1~6, 빈칸은 미선정)", "number", 1, 6],
  ["mobile_position", "모바일 이미지 기준점", "position"]
];
function extraMarkup(p={}) {
  return `<div class="admin-extra"><p class="admin-note">캠페인 정보와 HOME 전용 순서는 선택 입력입니다. 대표작 순서를 한 개라도 지정하면 지정한 작품만 표시됩니다. 순서가 겹치면 기존 WORK 순서를 따릅니다.</p><div class="admin-grid">${extraFields.map(([key,label,type,min,max])=>{
    const v=escapeHTML(p[key]??"");
    const input=type==="textarea"?`<textarea data-extra="${key}" rows="3">${v}</textarea>`:type==="position"?`<select data-extra="${key}">${[["50% 50%","가운데"],["0% 50%","왼쪽"],["100% 50%","오른쪽"],["50% 0%","상단"],["50% 100%","하단"],["0% 0%","왼쪽 상단"],["100% 0%","오른쪽 상단"],["0% 100%","왼쪽 하단"],["100% 100%","오른쪽 하단"],["25% 50%","왼쪽 25%"],["75% 50%","오른쪽 75%"]].map(([pos,name])=>`<option value="${pos}" ${pos===(p[key]||"50% 50%")?"selected":""}>${name}</option>`).join("")}</select>`:`<input data-extra="${key}" type="${type||"text"}" value="${v}" ${type==="number"?`min="${min}" max="${max}" step="1"`:""}>`;
    return `<label>${label}${input}</label>`;
  }).join("")}</div></div>`;
}
function readExtra(root) {
  const result={};
  for(const [key,label,type,min,max] of extraFields){const el=root.querySelector(`[data-extra="${key}"]`), raw=el.value.trim(); if(type==="number"&&el.validity.badInput)throw Error(`${label}: 숫자를 입력하세요.`); if(type==="number"&&raw){const n=Number(raw);if(!el.checkValidity()||!Number.isInteger(n)||n<min||n>max)throw Error(`${label}: ${min}~${max} 사이 정수를 입력하세요.`);result[key]=n;}else result[key]=raw||null;}
  return result;
}
$("upload-btn").insertAdjacentHTML("beforebegin",extraMarkup());

/* =========================
   LOGIN STATE
========================= */

async function refreshUI() {

  const {
    data: { session }
  } = await supabase.auth.getSession();


  const loggedIn = !!session;


  $("login-card").classList.toggle(
    "hidden",
    loggedIn
  );

  $("editor-card").classList.toggle(
    "hidden",
    !loggedIn
  );

  $("list-card").classList.toggle(
    "hidden",
    !loggedIn
  );


  if (loggedIn) {
    await loadList();
  }

}


/* =========================
   LOGIN
========================= */

$("login-btn").onclick = async () => {

  const email = $("login-email")
    .value
    .trim();

  const password = $("login-password")
    .value;


  if (!email || !password) {

    $("login-status").textContent =
      "이메일과 비밀번호를 입력해주세요.";

    return;
  }


  $("login-status").textContent =
    "로그인 중...";


  const { error } =
    await supabase.auth.signInWithPassword({
      email,
      password
    });


  if (error) {

    $("login-status").textContent =
      "로그인 실패: " + error.message;

    return;
  }


  $("login-status").textContent = "";

  await refreshUI();

};


/* ENTER 로그인 */

$("login-password").addEventListener(
  "keydown",
  (event) => {

    if (event.key === "Enter") {
      $("login-btn").click();
    }

  }
);


/* =========================
   LOGOUT
========================= */

$("logout-btn").onclick = async () => {

  await supabase.auth.signOut();

  await refreshUI();

};


/* =========================
   ORDER 밀기
========================= */

async function shiftOrdersFrom(startOrder) {

  const { data, error } =
    await supabase
      .from("projects")
      .select("id, sort_order")
      .gte("sort_order", startOrder)
      .order(
        "sort_order",
        {
          ascending: false
        }
      );


  if (error) {
    throw error;
  }


  for (const project of data || []) {

    const currentOrder =
      Number(project.sort_order || 0);


    const { error: updateError } =
      await supabase
        .from("projects")
        .update({
          sort_order: currentOrder + 1
        })
        .eq(
          "id",
          project.id
        );


    if (updateError) {
      throw updateError;
    }

  }

}


/* =========================
   PROJECT UPLOAD
========================= */

$("upload-btn").onclick = async () => {

  const title =
    $("title")
      .value
      .trim();


  const type =
    $("type")
      .value;


  const video =
    $("video")
      .value
      .trim();


  const rawSort =
    Number(
      $("sort").value
    );


  const sort =
    Number.isFinite(rawSort) &&
    rawSort >= 0
      ? Math.floor(rawSort)
      : 0;


  const featured =
    $("featured").value === "true";


  const file =
    $("thumb").files[0];


  if (!title || !file) {

    $("upload-status").textContent =
      "프로젝트명과 썸네일 이미지는 필수입니다.";

    return;
  }


  $("upload-status").textContent =
    "업로드 중...";


  try {

    const extra = readExtra($("editor-card"));

    /* ORDER 자동 밀기 */
    await shiftOrdersFrom(sort);


    /* 파일명 생성 */

    const safeName =
      `${Date.now()}-${file.name.replace(
        /[^a-zA-Z0-9._-]/g,
        "_"
      )}`;


    /* 썸네일 업로드 */

    const { error: uploadError } =
      await supabase.storage
        .from("thumbnails")
        .upload(
          safeName,
          file,
          {
            upsert: false
          }
        );


    if (uploadError) {
      throw uploadError;
    }


    /* 이미지 URL */

    const { data: publicData } =
      supabase.storage
        .from("thumbnails")
        .getPublicUrl(
          safeName
        );


    const thumbnail_url =
      publicData.publicUrl;


    /* DB 등록 */

    const { error: insertError } =
      await supabase
        .from("projects")
        .insert({

          title,

          type,

          video_url: video,

          thumbnail_url,

          featured,

          sort_order: sort,

          storage_path: safeName,
          ...extra

        });


    if (insertError) {

      await supabase.storage
        .from("thumbnails")
        .remove([
          safeName
        ]);

      throw insertError;
    }


    $("upload-status").textContent =
      `등록 완료. ORDER ${sort} 위치에 추가했습니다.`;


    /* 입력창 초기화 */

    $("title").value = "";

    $("type").value =
      "Brand Film";

    $("video").value = "";

    $("thumb").value = "";

    $("sort").value = "0";

    $("featured").value = "true";
    $("editor-card").querySelectorAll("[data-extra]").forEach(el => el.value = el.dataset.extra === "mobile_position" ? "50% 50%" : "");


    await loadList();

  }

  catch (error) {

    console.error(error);

    $("upload-status").textContent =
      error.message ||
      "등록 중 오류가 발생했습니다.";

  }

};


/* =========================
   PROJECT LIST
========================= */

async function loadList() {

  const { data, error } =
    await supabase
      .from("projects")
      .select("*")
      .order(
        "sort_order",
        {
          ascending: true
        }
      )
      .order(
        "created_at",
        {
          ascending: false
        }
      );


  const wrap =
    $("admin-list");


  wrap.innerHTML = "";


  if (error) {

    wrap.textContent =
      error.message;

    return;
  }


  (data || []).forEach((p) => {

    const item =
      document.createElement("div");


    item.className =
      "admin-item";


    item.innerHTML = `

      <img
        src="${escapeHTML(p.thumbnail_url || "")}"
        alt=""
      >

      <div>

        <h3>
          ${escapeHTML(p.brand_name || p.title || "")} ${escapeHTML(p.episode_name || p.campaign_name || "")}
        </h3>

        <p>
          ORDER ${p.sort_order ?? 0}
          · ${escapeHTML(p.type || "")}
          · ${
            p.featured
              ? "HOME + WORK"
              : "WORK ONLY"
          }
        </p>
        <p>메인 순서 ${p.hero_order ?? "기본"} · 대표작 순서 ${p.selected_order ?? "미지정"}</p>

      </div>


      <div
        style="
          display:flex;
          gap:8px;
        "
      >

        <button
          type="button"
          class="edit-btn"
        >
          EDIT
        </button>

        <button
          type="button"
          class="delete-btn"
        >
          DELETE
        </button>

      </div>

    `;


    /* EDIT */

    item
      .querySelector(".edit-btn")
      .onclick = () => {

        openEditor(
          p,
          item
        );

      };


    /* DELETE */

    item
      .querySelector(".delete-btn")
      .onclick = async () => {

        if (
          !confirm(
            `"${p.title}" 프로젝트를 삭제할까요?`
          )
        ) {
          return;
        }


        const deletedOrder =
          Number(
            p.sort_order || 0
          );


        const { error: delError } =
          await supabase
            .from("projects")
            .delete()
            .eq(
              "id",
              p.id
            );


        if (delError) {

          alert(
            delError.message
          );

          return;
        }


        /* 썸네일 삭제 */

        if (p.storage_path) {

          await supabase.storage
            .from("thumbnails")
            .remove([
              p.storage_path
            ]);

        }


        /* 뒤 ORDER 조회 */

        const {
          data: laterProjects,
          error: orderError
        } =
          await supabase
            .from("projects")
            .select(
              "id, sort_order"
            )
            .gt(
              "sort_order",
              deletedOrder
            )
            .order(
              "sort_order",
              {
                ascending: true
              }
            );


        if (orderError) {

          alert(
            orderError.message
          );

          await loadList();

          return;
        }


        /* ORDER 앞으로 당기기 */

        for (
          const project
          of laterProjects || []
        ) {

          const currentOrder =
            Number(
              project.sort_order || 0
            );


          const {
            error: updateError
          } =
            await supabase
              .from("projects")
              .update({
                sort_order:
                  currentOrder - 1
              })
              .eq(
                "id",
                project.id
              );


          if (updateError) {

            alert(
              updateError.message
            );

            break;
          }

        }


        await loadList();

      };


    wrap.appendChild(item);

  });

}


/* =========================
   EDIT WINDOW
========================= */

function openEditor(
  p,
  item
) {

  item.innerHTML = `

    <div
      style="
        grid-column:1/-1;
        display:grid;
        gap:16px;
        padding:10px 0;
      "
    >

      <label>

        PROJECT TITLE

        <input
          class="edit-title"
          type="text"
          value="${escapeHTML(p.title || "")}"
        >

      </label>


      <label>

        TYPE

        <select
          class="edit-type"
        >

          <option
            value="Brand Film"
            ${
              p.type === "Brand Film"
                ? "selected"
                : ""
            }
          >
            Brand Film
          </option>


          <option
            value="Commercial Film"
            ${
              p.type === "Commercial Film"
                ? "selected"
                : ""
            }
          >
            Commercial Film
          </option>


          <option
            value="Digital Contents"
            ${
              p.type === "Digital Contents"
                ? "selected"
                : ""
            }
          >
            Digital Contents
          </option>

        </select>

      </label>


      <label>

        VIDEO URL

        <input
          class="edit-video"
          type="text"
          value="${escapeHTML(p.video_url || "")}"
        >

      </label>


      <label>

        ORDER

        <input
          class="edit-order"
          type="number"
          min="0"
          value="${p.sort_order ?? 0}"
        >

      </label>


      <label>

        HOME

        <select
          class="edit-featured"
        >

          <option
            value="true"
            ${
              p.featured
                ? "selected"
                : ""
            }
          >
            HOME + WORK
          </option>


          <option
            value="false"
            ${
              !p.featured
                ? "selected"
                : ""
            }
          >
            WORK ONLY
          </option>

        </select>

      </label>


      <label>

        NEW THUMBNAIL

        <span
          style="
            font-size:10px;
            opacity:.6;
          "
        >
          선택하지 않으면 기존 이미지 유지
        </span>

        <input
          class="edit-thumb"
          type="file"
          accept="image/*"
        >

      </label>


      <div
        style="
          display:flex;
          gap:10px;
        "
      >

        <button
          type="button"
          class="save-btn"
        >
          SAVE
        </button>


        <button
          type="button"
          class="cancel-btn"
        >
          CANCEL
        </button>

      </div>


      <p
        class="edit-status"
        style="
          margin:0;
          font-size:12px;
        "
      ></p>

    </div>

  `;


  const typeSelect=item.querySelector(".edit-type");
  if(p.type && !Array.from(typeSelect.options).some(o=>o.value===p.type)){typeSelect.add(new Option(p.type,p.type,true,true));}
  item.querySelector(".edit-thumb").closest("label").insertAdjacentHTML("beforebegin",extraMarkup(p));

  /* CANCEL */

  item
    .querySelector(".cancel-btn")
    .onclick = () => {

      loadList();

    };


  /* SAVE */

  item
    .querySelector(".save-btn")
    .onclick = async () => {

      const status =
        item.querySelector(
          ".edit-status"
        );


      const title =
        item
          .querySelector(
            ".edit-title"
          )
          .value
          .trim();


      const type =
        item
          .querySelector(
            ".edit-type"
          )
          .value;


      const video =
        item
          .querySelector(
            ".edit-video"
          )
          .value
          .trim();


      const rawOrder =
        Number(
          item
            .querySelector(
              ".edit-order"
            )
            .value
        );


      const order =
        Number.isFinite(rawOrder) &&
        rawOrder >= 0
          ? Math.floor(rawOrder)
          : 0;


      const featured =
        item
          .querySelector(
            ".edit-featured"
          )
          .value === "true";


      const file =
        item
          .querySelector(
            ".edit-thumb"
          )
          .files[0];


      if (!title) {

        status.textContent =
          "프로젝트 제목을 입력해주세요.";

        return;
      }


      status.textContent =
        "저장 중...";


      try {

        const extra = readExtra(item);
        let thumbnailURL =
          p.thumbnail_url;


        let storagePath =
          p.storage_path;


        /* 썸네일 교체 */

        if (file) {

          const safeName =
            `${Date.now()}-${file.name.replace(
              /[^a-zA-Z0-9._-]/g,
              "_"
            )}`;


          const {
            error: uploadError
          } =
            await supabase.storage
              .from("thumbnails")
              .upload(
                safeName,
                file,
                {
                  upsert: false
                }
              );


          if (uploadError) {
            throw uploadError;
          }


          const {
            data: publicData
          } =
            supabase.storage
              .from("thumbnails")
              .getPublicUrl(
                safeName
              );


          thumbnailURL =
            publicData.publicUrl;


          storagePath =
            safeName;

        }


        /* DB 수정 */

        const {
          error: updateError
        } =
          await supabase
            .from("projects")
            .update({

              title,

              type,

              video_url:
                video,

              featured,

              sort_order:
                order,

              thumbnail_url:
                thumbnailURL,

              storage_path:
                storagePath,
              ...extra

            })
            .eq(
              "id",
              p.id
            );


        if (updateError) {
          throw updateError;
        }


        /* 이전 썸네일 삭제 */

        if (
          file &&
          p.storage_path &&
          p.storage_path !== storagePath
        ) {

          await supabase.storage
            .from("thumbnails")
            .remove([
              p.storage_path
            ]);

        }


        status.textContent =
          "수정 완료";


        await loadList();

      }

      catch (error) {

        console.error(error);

        status.textContent =
          "수정 실패: " +
          (
            error.message ||
            "오류가 발생했습니다."
          );

      }

    };

}


/* =========================
   HTML ESCAPE
========================= */

function escapeHTML(value) {

  return String(value)
    .replaceAll(
      "&",
      "&amp;"
    )
    .replaceAll(
      '"',
      "&quot;"
    )
    .replaceAll(
      "<",
      "&lt;"
    )
    .replaceAll(
      ">",
      "&gt;"
    );

}


/* =========================
   AUTH CHANGE
========================= */

supabase.auth.onAuthStateChange(
  () => {

    setTimeout(refreshUI, 0);

  }
);


/* =========================
   START
========================= */

refreshUI();
