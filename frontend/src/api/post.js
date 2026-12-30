import http from "./http";

export const getPostAll = () => {
  return http.get("post");
};

export const findPostByBookId = (id, isbn) => {
  return http.get("post/book/id", { params: { id, isbn } });
};

/** booksは{id, isbn}の配列(最大20件)。idとisbnを本の順に繰り返して送る。 */
export const getPostCounts = (books) => {
  const params = new URLSearchParams();
  books.forEach(({ id, isbn }) => {
    params.append("id", id);
    params.append("isbn", isbn || "");
  });
  return http.get("post/book/counts", { params });
};

export const getPostAllByUser =(userId) => {
  return http.get("post/user", { params: { userId } });
};

export const getPostRecord = (userId) => {
  return http.get("post/record", { params: { userId } });
};

export const getGooder = (postId) => {
  return http.get("post/good", { params: { postId } });
};

export const getGoodPostAll = (userId) => {
  return http.get("post/good/user", { params: { userId } });
};

// いいねした本人(userId)は認証トークンからサーバ側で復元されるため、postIdだけを送る
export const good = (postId) => {
  return http.post("post/good", { postId });
};

export const deleteGood = (postId) => {
  return http.post("post/good/delete", { postId });
};
